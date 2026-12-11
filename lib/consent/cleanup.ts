// 미동의 회원 정리 — 보유 기간 파기 크론(app/api/cron/retention-purge)이 하루 한 번 부른다.
// (a) 시행 뒤 가입·가입 동의를 마친 적 없음·결제 이력 없음·가입 7일 지남 → 계정 삭제(withdrawUser)
//     동의한 뒤 마이 > 동의 관리에서 끈 회원은 가입을 마친 회원이라 지우지 않는다(대화는 끌 때 이미 지웠다)
// (b) 시행 3개월 뒤부터, 시행 전 가입·필수 미동의·정리 기록 없음 → 대화 삭제(deleteConversations "bulk") 한 번
// (c) 회원이 동의를 껐는데(거부 기록) 대화 삭제가 실패한 채 남은 경우, 또는 마지막 정리 뒤로 대화가 또 저장된 경우
//     (진행 중이던 답의 저장 뒤 재확인이 실패) → 대화 삭제(deleteConversations "refused")를 다시 한다.
//     회원이 직접 요청한 삭제라 스위치와 상관없이 지운다(거부 라우트도 스위치 없이 바로 지운다). (a)(b)보다 먼저 돈다
// 🔴 되돌릴 수 없다 — (a)(b)는 enabled(env CONSENT_CLEANUP_ENABLED === "1")일 때만 지우고, 꺼져 있으면 건수만 센다.
// 크론 60초 한도 — 한 번에 (a) 50명·(b) 200명, 요청 시작부터 잰 시간 예산을 넘기면 사람 사이에서 멈춘다(남은 건 다음 날).
// 지우기 바로 전에 그 회원의 동의 기록을 다시 읽는다(페이지를 읽은 뒤 동의했을 수 있다).
// 조회 오류(회원·동의·정리 기록·결제)는 던진다 — 확인 못 한 회원을 지우지 않는다.
// 지우는 호출 자체가 실패하면 그 회원만 건너뛰고(로그·건수) 이어 간다. 연달아 5명 실패면 시스템 문제로 보고 멈춘다.
// 동의 판정은 버전을 보지 않는다(grantedAnyVersion) — 약관 버전을 올려도 어제 동의한 회원은 지우지 않는다.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { WithdrawResult } from "@/lib/auth/withdraw-user";
import { completedSignupConsent, grantedAnyVersion, sensitiveRefusedAt, type ConsentRecord } from "./gate";
import { conversationSavedSince } from "./conversations";
import { BULK_CLEANUP_AT, CONSENT_EFFECTIVE_AT, NEW_MEMBER_GRACE_DAYS, REQUIRED_ITEMS } from "./versions";

export type CleanupDeps = {
  db: SupabaseClient;
  enabled: boolean;
  /** 실패({ok:false})는 withdrawUser 가 이미 로그를 남긴다 — 여기선 세기만 한다 */
  withdrawUser: (userId: string) => Promise<WithdrawResult>;
  deleteConversations: (db: SupabaseClient, userId: string, kind: "refused" | "bulk") => Promise<{ deleted: boolean }>;
  hasPaymentHistory: (db: SupabaseClient, userId: string) => Promise<boolean>;
  /** ms — 시간 예산 계산용 */
  clock: () => number;
  /** 시간 예산의 시작(ms) — 크론 요청이 시작된 시각(파기 RPC 시간도 60초 안에 든다) */
  startedAt: number;
  /** 회원별 삭제 호출이 던졌을 때의 기록 — 라우트가 route 를 붙인다 */
  logError: (err: unknown, ctx: { userId: string; extra: Record<string, unknown> }) => Promise<void>;
};

export type CleanupResult = {
  executed: boolean;
  withdrawn: number;
  withdrawFailed: number;
  conversationsCleared: number;
  clearFailed: number;
  /** 이번에 본 대상 수(꺼져 있을 땐 지울 뻔한 수) */
  withdrawCandidates: number;
  bulkCandidates: number;
  /** (c) 거부 뒤 남은 대화를 다시 지운 회원 수 · 그 삭제가 또 실패한 수 */
  refusalRetried: number;
  refusalRetryFailed: number;
  /** 상한·시간 예산·연속 실패에 걸려 다 못 봤다 — 다음 날 이어서 한다 */
  stoppedEarly: boolean;
};

const DAY_MS = 86_400_000;
const LOOKBACK_DAYS = 30; // (a) 유예 뒤 이만큼 지난 가입은 더 보지 않는다(매일 도니 그 안에 끝난다)
const WITHDRAW_CAP = 50;
const BULK_CAP = 200;
const BUDGET_MS = 40_000;
const REFUSAL_LOOKBACK_DAYS = 30; // (c) 이만큼 지난 거부는 더 보지 않는다(매일 도니 그 안에 끝난다)
const MAX_FAILURE_STREAK = 5;
const PAGE = 1000; // Supabase Max rows 상한 — 넘게 달라고 해도 조용히 잘린다
const CHUNK = 100; // .in() 한 번에 넣을 id 수 — uuid 가 URL 에 들어간다(lib/push/store.ts 와 같은 이유)

type CreatedFilter = { gte?: string; lte?: string; lt?: string };

/** created_at 조건에 맞는 회원 id 한 쪽(id 순, cursor 다음부터). 탈퇴로 행이 빠져도 건너뛰지 않게 id 로 이어 읽는다 */
async function userPage(db: SupabaseClient, f: CreatedFilter, cursor: string | null): Promise<string[]> {
  let q = db.from("users").select("id");
  if (f.gte) q = q.gte("created_at", f.gte);
  if (f.lte) q = q.lte("created_at", f.lte);
  if (f.lt) q = q.lt("created_at", f.lt);
  if (cursor) q = q.gt("id", cursor);
  const { data, error } = await q.order("id").range(0, PAGE - 1);
  if (error) throw new Error(`users 조회 실패: ${error.message}`);
  return ((data ?? []) as { id: string }[]).map((r) => r.id);
}

/** ids 의 필수 항목 동의 기록. id 로 이어 읽는다(offset 이면 그 사이 지워진 행만큼 밀려 기록을 건너뛴다) */
async function consentRecords(db: SupabaseClient, ids: string[]): Promise<Map<string, ConsentRecord[]>> {
  const byUser = new Map<string, ConsentRecord[]>();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const chunk = ids.slice(i, i + CHUNK);
    for (let last = 0; ; ) {
      const { data, error } = await db
        .from("user_consents")
        .select("id, user_id, item, version, action, created_at")
        .in("user_id", chunk)
        .in("item", [...REQUIRED_ITEMS])
        .gt("id", last)
        .order("id")
        .range(0, PAGE - 1);
      if (error) throw new Error(`user_consents 조회 실패: ${error.message}`);
      const rows = (data ?? []) as (ConsentRecord & { id: number; user_id: string })[];
      for (const { item, version, action, created_at, user_id } of rows) {
        const rec: ConsentRecord = { item, version, action, created_at };
        const list = byUser.get(user_id);
        if (list) list.push(rec);
        else byUser.set(user_id, [rec]);
      }
      if (rows.length < PAGE) break;
      last = rows[rows.length - 1].id;
    }
  }
  return byUser;
}

/** ids 중 필수 동의가 빠진 회원(버전 무관) */
async function unconsented(db: SupabaseClient, ids: string[]): Promise<string[]> {
  const byUser = await consentRecords(db, ids);
  return ids.filter((id) => !grantedAnyVersion(byUser.get(id) ?? []));
}

/** ids 중 가입 동의를 마친 적이 없는 회원 — (a) 계정 삭제 대상. 동의한 뒤 끈 회원은 빠진다(대화만 지워졌고 계정은 남긴다) */
async function neverCompletedSignup(db: SupabaseClient, ids: string[]): Promise<string[]> {
  const byUser = await consentRecords(db, ids);
  return ids.filter((id) => !completedSignupConsent(byUser.get(id) ?? []));
}

/** 최근 REFUSAL_LOOKBACK_DAYS 안에 민감정보 거부 기록을 남긴 회원(중복 없이). id 로 이어 읽는다 */
async function recentRefusers(db: SupabaseClient, since: string): Promise<string[]> {
  const ids = new Set<string>();
  for (let last = 0; ; ) {
    const { data, error } = await db
      .from("user_consents")
      .select("id, user_id")
      .eq("item", "sensitive")
      .eq("action", "refused")
      .gte("created_at", since)
      .gt("id", last)
      .order("id")
      .range(0, PAGE - 1);
    if (error) throw new Error(`user_consents 거부 기록 조회 실패: ${error.message}`);
    const rows = (data ?? []) as { id: number; user_id: string }[];
    for (const r of rows) ids.add(r.user_id);
    if (rows.length < PAGE) return [...ids];
    last = rows[rows.length - 1].id;
  }
}

/** ids 의 마지막 대화 정리 시각(consent_cleanups.done_at) */
async function cleanedAt(db: SupabaseClient, ids: string[]): Promise<Map<string, string>> {
  const at = new Map<string, string>();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await db
      .from("consent_cleanups")
      .select("user_id, done_at")
      .in("user_id", ids.slice(i, i + CHUNK))
      .range(0, PAGE - 1); // user_id 가 키라 한 묶음이 1000행을 넘지 않는다
    if (error) throw new Error(`consent_cleanups 조회 실패: ${error.message}`);
    for (const r of (data ?? []) as { user_id: string; done_at: string }[]) at.set(r.user_id, r.done_at);
  }
  return at;
}

/** ids 중 지금도 동의를 끈 상태인데(민감정보 가장 최근 기록이 거부) 지울 것이 남은 회원:
 *  그 거부 뒤로 대화를 지운 적이 없거나(삭제 실패), 마지막 정리 뒤로 상담 대화·위기 기록이 또 저장됐다(진행 중이던 답의 저장 뒤 재확인 실패) */
async function refusedNotCleared(db: SupabaseClient, ids: string[]): Promise<string[]> {
  const records = await consentRecords(db, ids);
  const at = await cleanedAt(db, ids);
  const out: string[] = [];
  for (const id of ids) {
    const refusedAt = sensitiveRefusedAt(records.get(id) ?? []);
    if (refusedAt === null) continue;
    const done = at.get(id);
    if (done === undefined || Date.parse(done) < Date.parse(refusedAt) || (await conversationSavedSince(db, id, done))) out.push(id);
  }
  return out;
}

/** 대화 정리 기록(refused·bulk 무엇이든)이 이미 있는 회원 */
async function alreadyCleaned(db: SupabaseClient, ids: string[]): Promise<Set<string>> {
  const done = new Set<string>();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await db
      .from("consent_cleanups")
      .select("user_id")
      .in("user_id", ids.slice(i, i + CHUNK))
      .range(0, PAGE - 1); // user_id 가 키라 한 묶음이 1000행을 넘지 않는다
    if (error) throw new Error(`consent_cleanups 조회 실패: ${error.message}`);
    for (const r of (data ?? []) as { user_id: string }[]) done.add(r.user_id);
  }
  return done;
}

export async function cleanupUnconsented(deps: CleanupDeps, now: Date): Promise<CleanupResult> {
  const { db, enabled } = deps;
  const outOfTime = () => deps.clock() - deps.startedAt >= BUDGET_MS;
  // 지우기 직전 재확인 — 조회 오류는 던진다
  const stillUnconsented = async (id: string) => (await unconsented(db, [id])).length > 0;
  const stillNeverCompleted = async (id: string) => (await neverCompletedSignup(db, [id])).length > 0;
  let streak = 0; // 연속 삭제 실패 수
  const halted = () => streak >= MAX_FAILURE_STREAK;
  const r: CleanupResult = {
    executed: enabled,
    withdrawn: 0,
    withdrawFailed: 0,
    conversationsCleared: 0,
    clearFailed: 0,
    withdrawCandidates: 0,
    bulkCandidates: 0,
    refusalRetried: 0,
    refusalRetryFailed: 0,
    stoppedEarly: false,
  };
  if (now.getTime() < CONSENT_EFFECTIVE_AT.getTime()) return r;

  // (c) 거부했는데 삭제가 실패한 채 남은 회원 — 스위치와 상관없이 다시 지운다
  const refusers = await recentRefusers(db, new Date(now.getTime() - REFUSAL_LOOKBACK_DAYS * DAY_MS).toISOString());
  scanC: for (let i = 0; i < refusers.length; i += CHUNK) {
    for (const id of await refusedNotCleared(db, refusers.slice(i, i + CHUNK))) {
      if (outOfTime() || halted()) {
        r.stoppedEarly = true;
        break scanC;
      }
      if (!(await refusedNotCleared(db, [id])).length) continue; // 읽은 뒤 다시 동의했거나 그새 지워졌다
      try {
        await deps.deleteConversations(db, id, "refused");
        r.refusalRetried++;
        streak = 0;
      } catch (err) {
        await deps.logError(err, { userId: id, extra: { severity: "CONSENT_REFUSAL_RETRY_FAILED" } });
        r.refusalRetryFailed++;
        streak++;
      }
    }
  }

  // (a) 신규 미동의 — 가입 [max(시행, 지금−유예−30일), 지금−유예]
  const hi = now.getTime() - NEW_MEMBER_GRACE_DAYS * DAY_MS;
  const lo = Math.max(CONSENT_EFFECTIVE_AT.getTime(), hi - LOOKBACK_DAYS * DAY_MS);
  if (lo <= hi) {
    const range = { gte: new Date(lo).toISOString(), lte: new Date(hi).toISOString() };
    scanA: for (let cursor: string | null = null; ; ) {
      if (outOfTime()) {
        r.stoppedEarly = true;
        break;
      }
      const page = await userPage(db, range, cursor);
      if (page.length === 0) break;
      cursor = page[page.length - 1];
      for (const id of await neverCompletedSignup(db, page)) {
        if (outOfTime() || halted() || (enabled && r.withdrawn + r.withdrawFailed >= WITHDRAW_CAP)) {
          r.stoppedEarly = true;
          break scanA;
        }
        if (await deps.hasPaymentHistory(db, id)) continue;
        if (enabled && !(await stillNeverCompleted(id))) continue;
        r.withdrawCandidates++;
        if (!enabled) continue;
        let ok = false;
        try {
          ok = (await deps.withdrawUser(id)).ok;
        } catch (err) {
          await deps.logError(err, { userId: id, extra: { severity: "CONSENT_CLEANUP_WITHDRAW_THREW" } });
        }
        if (ok) {
          r.withdrawn++;
          streak = 0;
        } else {
          r.withdrawFailed++;
          streak++;
        }
      }
      if (page.length < PAGE) break;
    }
  }

  // (b) 시행 3개월 — 시행 전 가입·미동의·정리 기록 없음 → 대화만 지운다(계정은 남긴다)
  if (now.getTime() >= BULK_CLEANUP_AT.getTime() && !halted()) {
    const range = { lt: CONSENT_EFFECTIVE_AT.toISOString() };
    scanB: for (let cursor: string | null = null; ; ) {
      if (outOfTime()) {
        r.stoppedEarly = true;
        break;
      }
      const page = await userPage(db, range, cursor);
      if (page.length === 0) break;
      cursor = page[page.length - 1];
      const missing = await unconsented(db, page);
      const done = await alreadyCleaned(db, missing);
      for (const id of missing) {
        if (done.has(id)) continue;
        if (outOfTime() || halted() || (enabled && r.conversationsCleared + r.clearFailed >= BULK_CAP)) {
          r.stoppedEarly = true;
          break scanB;
        }
        if (enabled && !(await stillUnconsented(id))) continue;
        r.bulkCandidates++;
        if (!enabled) continue;
        try {
          if ((await deps.deleteConversations(db, id, "bulk")).deleted) r.conversationsCleared++;
          streak = 0;
        } catch (err) {
          await deps.logError(err, { userId: id, extra: { severity: "CONSENT_CLEANUP_CLEAR_FAILED" } });
          r.clearFailed++;
          streak++;
        }
      }
      if (page.length < PAGE) break;
    }
  }

  return r;
}
