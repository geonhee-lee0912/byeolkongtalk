// retention-purge-cron.test.ts 전용 가짜 — @/lib/supabase · @/lib/logger 자리에 들어간다(테스트의 resolve 훅).

export const state = {
  calls: [] as { fn: string; args: unknown }[],
  /** 미동의 정리(cleanupUnconsented)가 읽은 표 — 빈 표처럼 답한다 */
  reads: [] as string[],
  /** 설정하면 표 조회가 이 오류를 낸다 */
  readError: null as { message: string } | null,
  logs: [] as { level: "info" | "warn" | "error"; what: unknown; ctx: unknown }[],
  result: { data: null, error: null } as { data: unknown; error: { message: string; code?: string } | null },
};

export function reset(result: typeof state.result): void {
  state.calls = [];
  state.reads = [];
  state.readError = null;
  state.logs = [];
  state.result = result;
}

// 어떤 조건을 붙여도 자기 자신을 돌려주고, await 하면 빈 결과(또는 readError)
function emptyQuery(table: string): unknown {
  state.reads.push(table);
  const q: Record<string, unknown> = {
    then: (f: (v: unknown) => unknown, r?: (e: unknown) => unknown) =>
      Promise.resolve({ data: state.readError ? null : [], error: state.readError }).then(f, r),
  };
  for (const m of ["select", "eq", "in", "gt", "gte", "lt", "lte", "order", "range"]) q[m] = () => q;
  return q;
}

export function getServiceSupabase() {
  return {
    from: emptyQuery,
    rpc: async (fn: string, args: unknown) => {
      state.calls.push({ fn, args });
      return state.result;
    },
  };
}

export async function logError(what: unknown, ctx: unknown) {
  state.logs.push({ level: "error", what, ctx });
}
export async function logWarn(what: unknown, ctx: unknown) {
  state.logs.push({ level: "warn", what, ctx });
}
export async function logInfo(what: unknown, ctx: unknown) {
  state.logs.push({ level: "info", what, ctx });
}
