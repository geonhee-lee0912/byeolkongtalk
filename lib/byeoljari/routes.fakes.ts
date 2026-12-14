// routes.test.ts 전용 가짜 — 인연 별자리 만들기·참여 라우트가 import 하는 @/lib/supabase · @/lib/session · @/lib/logger 자리에 들어간다.
// DB 는 메모리 흉내: 조회는 항상 '없음', insert 는 id 를 돌려준다. 라우트가 부른 것은 state.calls 에 "<op>:<표>" 로 남는다.
type Result = { data: unknown; error: null };

export const state: { calls: string[] } = { calls: [] };
export function reset(): void {
  state.calls = [];
}

class FakeQuery implements PromiseLike<Result> {
  private op: "select" | "insert" = "select";
  constructor(private readonly table: string) {}
  select(_columns?: string, _opts?: unknown): this {
    return this;
  }
  insert(_row: unknown): this {
    this.op = "insert";
    return this;
  }
  order(): this {
    return this;
  }
  limit(): this {
    return this;
  }
  eq(): this {
    return this;
  }
  is(): this {
    return this;
  }
  single(): Promise<Result> {
    return Promise.resolve().then(() => this.run(true));
  }
  maybeSingle(): Promise<Result> {
    return Promise.resolve().then(() => this.run(true));
  }
  then<A = Result, B = never>(
    onFulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
    onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve()
      .then(() => this.run(false))
      .then(onFulfilled, onRejected);
  }
  private run(single: boolean): Result {
    state.calls.push(`${this.op}:${this.table}`);
    if (this.op === "insert") return { data: { id: "00000000-0000-4000-8000-000000000001" }, error: null };
    return { data: single ? null : this.table === "star_maps" ? [] : null, error: null }; // single·maybeSingle = 없음
  }
}

export function getServiceSupabase() {
  return { from: (table: string) => new FakeQuery(table) };
}
export async function getSession() {
  return { userId: null, anonymousId: "anon-test", isAuthenticated: false };
}
export async function logError(): Promise<void> {}
export async function logWarn(): Promise<void> {}
export async function logInfo(): Promise<void> {}
