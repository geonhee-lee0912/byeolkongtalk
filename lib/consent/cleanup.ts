// 미동의 회원 정리 — 보유 기간 파기 크론(app/api/cron/retention-purge)이 하루 한 번 부른다.
// (a) 시행 뒤 가입·필수 미동의·결제 이력 없음·가입 7일 지남 → 계정 삭제(withdrawUser)
// (b) 시행 3개월 뒤부터, 시행 전 가입·필수 미동의·정리 기록 없음 → 대화 삭제(deleteConversations "bulk") 한 번
// 🔴 되돌릴 수 없다 — enabled(env CONSENT_CLEANUP_ENABLED === "1")일 때만 지우고, 꺼져 있으면 건수만 센다.
// 크론 60초 한도 — 한 번에 (a) 50명·(b) 200명, 두 단계가 함께 쓰는 시간 예산을 넘기면 사람 사이에서 멈춘다(남은 건 다음 날).
// 오류(DB 조회 실패 등)는 던진다 — 확인 못 한 회원을 지우지 않는다.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { WithdrawResult } from "@/lib/auth/withdraw-user";
import { computeMissing, type ConsentRecord } from "./gate";
import { BULK_CLEANUP_AT, CONSENT_EFFECTIVE_AT, NEW_MEMBER_GRACE_DAYS, REQUIRED_ITEMS } from "./versions";

export type CleanupDeps = {
  db: SupabaseClient;
  enabled: boolean;
  /** 실패({ok:false})는 withdrawUser 가 이미 로그를 남긴다 — 여기선 세기만 한다 */
  withdrawUser: (userId: string) => Promise<WithdrawResult>;
  deleteConversations: (db: SupabaseClient, userId: string, kind: "bulk") => Promise<{ deleted: boolean }>;
  hasPaymentHistory: (db: SupabaseClient, userId: string) => Promise<boolean>;
  /** ms — 시간 예산 계산용 */
  clock: () => number;
};

export type CleanupResult = {
  executed: boolean;
  withdrawn: number;
  withdrawFailed: number;
  conversationsCleared: number;
  /** 이번에 본 대상 수(꺼져 있을 땐 지울 뻔한 수) */
  withdrawCandidates: number;
  bulkCandidates: number;
  /** 상한·시간 예산에 걸려 다 못 봤다 — 다음 날 이어서 한다 */
  stoppedEarly: boolean;
};

const DAY_MS = 86_400_000;
const LOOKBACK_DAYS = 30; // (a) 유예 뒤 이만큼 지난 가입은 더 보지 않는다(매일 도니 그 안에 끝난다)
const WITHDRAW_CAP = 50;
const BULK_CAP = 200;
const BUDGET_MS = 40_000;
const PAGE = 1000; // Supabase Max rows 상한 — 넘게 달라고 해도 조용히 잘린다
const CHUNK = 500; // .in() 한 번에 넣을 id 수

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

/** ids 중 필수 동의가 빠진 회원 — 판정은 computeMissing 그대로(회원마다 따로 묻지 않고 묶어서 읽는다) */
async function missingConsent(db: SupabaseClient, ids: string[], now: Date): Promise<string[]> {
  const byUser = new Map<string, ConsentRecord[]>();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const chunk = ids.slice(i, i + CHUNK);
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await db
        .from("user_consents")
        .select("user_id, item, version, action, created_at")
        .in("user_id", chunk)
        .in("item", [...REQUIRED_ITEMS])
        .order("id")
        .range(from, from + PAGE - 1);
      if (error) throw new Error(`user_consents 조회 실패: ${error.message}`);
      const rows = (data ?? []) as (ConsentRecord & { user_id: string })[];
      for (const { user_id, ...rec } of rows) {
        const list = byUser.get(user_id);
        if (list) list.push(rec);
        else byUser.set(user_id, [rec]);
      }
      if (rows.length < PAGE) break;
    }
  }
  return ids.filter((id) => computeMissing(byUser.get(id) ?? [], now).length > 0);
}

/** 대화 정리 기록(refused·bulk 무엇이든)이 이미 있는 회원 */
async function alreadyCleaned(db: SupabaseClient, ids: string[]): Promise<Set<string>> {
  const done = new Set<string>();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await db
      .from("consent_cleanups")
      .select("user_id")
      .in("user_id", ids.slice(i, i + CHUNK))
      .range(0, PAGE - 1); // user_id 가 키라 한 묶음(500)이 1000행을 넘지 않는다
    if (error) throw new Error(`consent_cleanups 조회 실패: ${error.message}`);
    for (const r of (data ?? []) as { user_id: string }[]) done.add(r.user_id);
  }
  return done;
}

export async function cleanupUnconsented(deps: CleanupDeps, now: Date): Promise<CleanupResult> {
  const { db, enabled } = deps;
  const start = deps.clock();
  const outOfTime = () => deps.clock() - start >= BUDGET_MS;
  const r: CleanupResult = {
    executed: enabled,
    withdrawn: 0,
    withdrawFailed: 0,
    conversationsCleared: 0,
    withdrawCandidates: 0,
    bulkCandidates: 0,
    stoppedEarly: false,
  };
  if (now.getTime() < CONSENT_EFFECTIVE_AT.getTime()) return r;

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
      for (const id of await missingConsent(db, page, now)) {
        if (outOfTime() || (enabled && r.withdrawn + r.withdrawFailed >= WITHDRAW_CAP)) {
          r.stoppedEarly = true;
          break scanA;
        }
        if (await deps.hasPaymentHistory(db, id)) continue;
        r.withdrawCandidates++;
        if (!enabled) continue;
        const res = await deps.withdrawUser(id);
        if (res.ok) r.withdrawn++;
        else r.withdrawFailed++;
      }
      if (page.length < PAGE) break;
    }
  }

  // (b) 시행 3개월 — 시행 전 가입·미동의·정리 기록 없음 → 대화만 지운다(계정은 남긴다)
  if (now.getTime() >= BULK_CLEANUP_AT.getTime()) {
    const range = { lt: CONSENT_EFFECTIVE_AT.toISOString() };
    scanB: for (let cursor: string | null = null; ; ) {
      if (outOfTime()) {
        r.stoppedEarly = true;
        break;
      }
      const page = await userPage(db, range, cursor);
      if (page.length === 0) break;
      cursor = page[page.length - 1];
      const missing = await missingConsent(db, page, now);
      const done = await alreadyCleaned(db, missing);
      for (const id of missing) {
        if (done.has(id)) continue;
        if (outOfTime() || (enabled && r.conversationsCleared >= BULK_CAP)) {
          r.stoppedEarly = true;
          break scanB;
        }
        r.bulkCandidates++;
        if (!enabled) continue;
        if ((await deps.deleteConversations(db, id, "bulk")).deleted) r.conversationsCleared++;
      }
      if (page.length < PAGE) break;
    }
  }

  return r;
}
