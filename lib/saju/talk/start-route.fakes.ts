// start-route.test.ts 전용 가짜 — 세션·동의·스위치·DB·별·중복 방어·로거 자리에 들어간다(테스트의 resolve 훅).
// 사주 계산·가격·차례 판정은 진짜가 돈다. calls 에 DB·별 호출이 남아 "0회" 계약을 잠근다.
import { NextResponse } from "next/server";

type Row = Record<string, unknown>;

export const state = {
  calls: [] as string[],
  open: false,
  consentBlocked: false,
  profiles: [] as Row[],
  prevReadings: [] as Row[],
  messages: [] as Row[],
  /** consent_cleanups.done_at — 마지막으로 대화를 지운 시각(없으면 null) */
  clearedAt: null as string | null,
  balance: 1000,
  spendOk: true,
  /** spendOk=false 일 때의 실패 사유 — insufficient 가 아니면 결과 불명 */
  spendReason: "insufficient" as string,
  dup: null as { id: string; starsSpent: number } | null,
  dupSigs: [] as Record<string, unknown>[],
  inserted: [] as Row[],
  deleted: [] as string[],
  spends: [] as { amount: number; opts: Record<string, unknown> }[],
  logs: [] as { message: string; ctx: Record<string, unknown> }[],
};

export function reset(): void {
  state.calls = [];
  state.open = false;
  state.consentBlocked = false;
  state.profiles = [];
  state.prevReadings = [];
  state.messages = [];
  state.clearedAt = null;
  state.balance = 1000;
  state.spendOk = true;
  state.spendReason = "insufficient";
  state.dup = null;
  state.dupSigs = [];
  state.inserted = [];
  state.deleted = [];
  state.spends = [];
  state.logs = [];
}

// ── @/lib/session ──
export async function getSession() {
  state.calls.push("getSession");
  return { userId: "u1", anonId: null };
}

// ── @/lib/consent/require ──
export async function requireConsent(_userId: string | null) {
  state.calls.push("requireConsent");
  return state.consentBlocked ? NextResponse.json({ error: "consent_required", missing: ["terms"] }, { status: 403 }) : null;
}

// ── @/lib/saju/talk/open ── 상수는 그대로 두고 스위치만 state 로 켠다
export const SAJU_TALK_OPEN = false;
export function sajuTalkClosedResponse() {
  state.calls.push("sajuTalkClosedResponse");
  if (state.open) return null;
  return NextResponse.json({ error: "사주톡은 곧 열려", code: "SERVICE_CLOSED" }, { status: 410 });
}

// ── @/lib/supabase ──
export function getServiceSupabase() {
  return {
    from(table: string) {
      let op = "select";
      let ids: unknown[] | null = null;
      let readingId: unknown = null;
      let userId: unknown = undefined; // .eq("user_id") 를 안 걸면 남의 행도 돌려준다 — 라우트의 소유 필터를 잠근다
      const q = {
        select: (_c?: string) => q,
        insert: (row: Row) => {
          op = "insert";
          state.calls.push(`insert:${table}`);
          state.inserted.push(row);
          return q;
        },
        delete: () => {
          op = "delete";
          state.calls.push(`delete:${table}`);
          return q;
        },
        in: (_c: string, v: unknown[]) => {
          ids = v;
          return q;
        },
        eq: (c: string, v: unknown) => {
          if (op === "delete" && c === "id") state.deleted.push(String(v));
          if (c === "reading_id") readingId = v;
          if (c === "user_id") userId = v;
          return q;
        },
        or: () => q,
        order: () => q,
        limit: () => q,
        single: async () => ({ data: { id: "new-reading" }, error: null }),
        maybeSingle: async () => {
          state.calls.push(`maybeSingle:${table}`);
          if (table === "consent_cleanups") return { data: state.clearedAt ? { done_at: state.clearedAt } : null, error: null };
          return { data: null, error: null };
        },
        then: (resolve: (v: { data: unknown; error: null }) => void) => {
          if (op !== "select") return resolve({ data: null, error: null });
          state.calls.push(`select:${table}`);
          if (table === "user_profiles") {
            const rows = state.profiles.filter((r) => (!ids || ids.includes(r.id)) && (userId === undefined || r.user_id === userId));
            return resolve({ data: rows, error: null });
          }
          if (table === "readings") return resolve({ data: state.prevReadings, error: null });
          if (table === "messages") return resolve({ data: state.messages.filter((m) => m.reading_id === readingId), error: null });
          return resolve({ data: [], error: null });
        },
      };
      return q;
    },
  };
}

// ── @/lib/stars ──
export async function getStarBalance() {
  state.calls.push("getStarBalance");
  return state.balance;
}
export async function spendStars(_userId: string, amount: number, opts: Record<string, unknown>) {
  state.calls.push("spendStars");
  state.spends.push({ amount, opts });
  return state.spendOk ? { success: true, balance: state.balance - amount } : { success: false, reason: state.spendReason, balance: 0 };
}

// ── @/lib/reading-dedupe ──
export async function findRecentDuplicateReading(_userId?: string, sig?: Record<string, unknown>) {
  state.calls.push("findRecentDuplicateReading");
  if (sig) state.dupSigs.push(sig);
  return state.dup;
}

// ── @/lib/logger ──
export async function logError(err: unknown, ctx: Record<string, unknown>) {
  state.logs.push({ message: err instanceof Error ? err.message : String(err), ctx });
}
export async function logWarn() {}
export async function logInfo() {}
export function ctxFromRequest(_req: unknown, ctx: unknown) {
  return ctx;
}
