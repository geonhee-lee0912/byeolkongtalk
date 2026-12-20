// consent-routes.test.ts 전용 가짜 — @/lib/supabase · @/lib/session · @/lib/logger · @/lib/stars 자리에 들어간다.
// DB 는 메모리 표(state.tables). eq / neq / in / range / order / limit 필터와 select·insert·upsert·update·delete 를 지원하고,
// 조회는 모든 칸을 돌려준다. 호출은 state.ops 에 "<동작>:<표>" 로 남는다.
type Row = Record<string, unknown>;
type DbError = { message: string };
type Result = { data: unknown; error: DbError | null; count?: number | null };
type LogCtx = { route?: string; userId?: string | null; extra?: Record<string, unknown> };

export const USER_ID = "2f1c7a3e-1b2c-4d5e-8f90-1234567890ab";

type State = {
  sessionUserId: string | null;
  tables: Record<string, Row[]>;
  /** 표 이름 → 그 표의 모든 호출이 낼 오류. "표:select" 처럼 동작을 붙이면 그 동작만 */
  tableErrors: Record<string, DbError | undefined>;
  rpcError: DbError | null;
  ops: string[];
  rpcs: { fn: string; args: Row }[];
  logs: { level: string; message: string; route?: string; step?: unknown }[];
  /** chargeStars 호출 기록 — 같은 paymentId 는 한 번만(DB 의 payment_id 유니크 흉내) */
  charges: { userId: string; amount: number; paymentId: string; source: string }[];
  chargeFail: boolean;
  clock: number;
};

function fresh(): State {
  return {
    sessionUserId: USER_ID,
    tables: {},
    tableErrors: {},
    rpcError: null,
    ops: [],
    rpcs: [],
    logs: [],
    charges: [],
    chargeFail: false,
    clock: Date.parse("2026-12-11T01:00:00Z"),
  };
}
export const state: State = fresh();
export function reset(): void {
  Object.assign(state, fresh());
}
export const rows = (table: string): Row[] => (state.tables[table] ??= []);

const PK: Record<string, string> = { consent_cleanups: "user_id", ad_consents: "user_id" };

class Query implements PromiseLike<Result> {
  private op: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  private payload: Row | Row[] = {};
  private head = false;
  private wantCount = false;
  private rangeFrom: number | null = null;
  private rangeTo = 0;
  private readonly preds: ((r: Row) => boolean)[] = [];
  constructor(private readonly table: string) {}

  select(_c = "*", opts?: { count?: string; head?: boolean }): this {
    this.wantCount = opts?.count === "exact";
    this.head = !!opts?.head;
    return this;
  }
  insert(p: Row | Row[]): this {
    this.op = "insert";
    this.payload = p;
    return this;
  }
  upsert(p: Row): this {
    this.op = "upsert";
    this.payload = p;
    return this;
  }
  update(p: Row): this {
    this.op = "update";
    this.payload = p;
    return this;
  }
  delete(): this {
    this.op = "delete";
    return this;
  }
  eq(c: string, v: unknown): this {
    this.preds.push((r) => r[c] === v);
    return this;
  }
  neq(c: string, v: unknown): this {
    this.preds.push((r) => r[c] !== v);
    return this;
  }
  is(c: string, v: unknown): this {
    this.preds.push((r) => (r[c] ?? null) === v);
    return this;
  }
  in(c: string, vs: unknown[]): this {
    this.preds.push((r) => vs.includes(r[c]));
    return this;
  }
  order(): this {
    return this;
  }
  limit(): this {
    return this;
  }
  range(a: number, b: number): this {
    this.rangeFrom = a;
    this.rangeTo = b;
    return this;
  }
  maybeSingle(): Promise<Result> {
    return Promise.resolve().then(() => {
      const r = this.run();
      return { ...r, data: Array.isArray(r.data) ? (r.data[0] ?? null) : r.data };
    });
  }
  single(): Promise<Result> {
    return this.maybeSingle();
  }
  then<A = Result, B = never>(
    f?: ((v: Result) => A | PromiseLike<A>) | null,
    r?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve()
      .then(() => this.run())
      .then(f, r);
  }

  private run(): Result {
    const { table, op } = this;
    state.ops.push(`${op}:${table}`);
    const err = state.tableErrors[`${table}:${op}`] ?? state.tableErrors[table];
    if (err) return { data: null, error: err };
    const t = rows(table);
    const match = (r: Row) => this.preds.every((p) => p(r));
    if (op === "insert" || op === "upsert") {
      for (const p of Array.isArray(this.payload) ? this.payload : [this.payload]) {
        const row: Row = { created_at: new Date((state.clock += 1000)).toISOString(), ...p };
        const pk = PK[table];
        const i = op === "upsert" && pk ? t.findIndex((x) => x[pk] === row[pk]) : -1;
        if (i >= 0) t[i] = row;
        else t.push(row);
      }
      return { data: null, error: null };
    }
    if (op === "update") {
      for (const r of t) if (match(r)) Object.assign(r, this.payload);
      return { data: null, error: null };
    }
    if (op === "delete") {
      state.tables[table] = t.filter((r) => !match(r));
      return { data: null, error: null };
    }
    let hit = t.filter(match);
    const count = hit.length;
    if (this.rangeFrom !== null) hit = hit.slice(this.rangeFrom, this.rangeTo + 1);
    return { data: this.head ? null : hit, error: null, count: this.wantCount ? count : null };
  }
}

export function getServiceSupabase() {
  return {
    from: (table: string) => new Query(table),
    // push_set_ad_consent 만 흉내 — 동의 행을 granted 로 만든다
    rpc: async (fn: string, args: Row) => {
      state.ops.push(`rpc:${fn}`);
      state.rpcs.push({ fn, args });
      if (state.rpcError) return { data: null, error: state.rpcError };
      const now = new Date(state.clock).toISOString();
      rows("ad_consents").push({ user_id: args.p_user_id, status: "granted", first_granted_at: now, granted_at: now });
      return { data: { ok: true, changed: true, status: "granted", at: now }, error: null };
    },
  };
}

export async function getSession() {
  const userId = state.sessionUserId;
  return { userId, anonymousId: null, isAuthenticated: !!userId };
}

function record(level: string, message: string, ctx: LogCtx = {}): void {
  state.logs.push({ level, message, route: ctx.route, step: ctx.extra?.step });
}
export async function logError(err: unknown, ctx?: LogCtx): Promise<void> {
  record("error", err instanceof Error ? err.message : JSON.stringify(err), ctx);
}
export async function logWarn(message: string, ctx?: LogCtx): Promise<void> {
  record("warn", message, ctx);
}
export async function logInfo(message: string, ctx?: LogCtx): Promise<void> {
  record("info", message, ctx);
}

// 별 지급 가짜 — 같은 paymentId 는 멱등 성공(기록 안 늘림)
export async function chargeStars(userId: string, amount: number, paymentId: string, source: string) {
  if (state.chargeFail) return { success: false, balance: 0 };
  const dup = state.charges.some((c) => c.paymentId === paymentId);
  if (!dup) state.charges.push({ userId, amount, paymentId, source });
  return { success: true, balance: 0, idempotent: dup };
}
