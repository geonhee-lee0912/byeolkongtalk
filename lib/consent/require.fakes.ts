// require.test.ts 전용 가짜 — @/lib/consent/gate · @/lib/supabase · @/lib/logger 자리에 들어간다.
export const state: { missing: string[]; throws: boolean; calls: string[]; logs: string[] } = {
  missing: [],
  throws: false,
  calls: [],
  logs: [],
};
export function reset(): void {
  state.missing = [];
  state.throws = false;
  state.calls = [];
  state.logs = [];
}
export function getServiceSupabase(): object {
  return {};
}
export async function getMissingConsents(_db: unknown, userId: string): Promise<string[]> {
  state.calls.push(userId);
  if (state.throws) throw new Error("db down");
  return state.missing;
}
export async function logError(err: unknown): Promise<void> {
  state.logs.push(err instanceof Error ? err.message : String(err));
}
export function ctxFromRequest(): object {
  return {};
}
