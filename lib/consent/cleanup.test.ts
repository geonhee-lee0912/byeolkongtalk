// 미동의 정리 크론(cleanupUnconsented) — 되돌릴 수 없는 삭제라 대상·상한·스위치를 잠근다.
// DB 는 메모리 표, 탈퇴·대화 삭제·결제 이력은 가짜 함수로 바꿔 끼운다(네트워크 안 씀).
import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanupUnconsented, type CleanupDeps } from "./cleanup";
import { BULK_CLEANUP_AT, CONSENT_EFFECTIVE_AT, CONSENT_VERSIONS, REQUIRED_ITEMS } from "./versions";

type Row = Record<string, unknown>;
const DAY = 86_400_000;
const MAX_ROWS = 1000; // Supabase Max rows — 넘는 결과는 조용히 잘린다(가짜도 똑같이 자른다)

// ── 메모리 DB ─────────────────────────────────────────────
class Query implements PromiseLike<{ data: Row[]; error: null }> {
  private readonly preds: ((r: Row) => boolean)[] = [];
  private orderCol: string | null = null;
  private from = 0;
  private to = Infinity;
  constructor(
    private readonly tables: Record<string, Row[]>,
    private readonly table: string,
  ) {}
  select(): this {
    return this;
  }
  eq(c: string, v: unknown): this {
    this.preds.push((r) => r[c] === v);
    return this;
  }
  in(c: string, vs: unknown[]): this {
    assert.ok(vs.length <= 500, `.in() 에 ${vs.length}개`);
    this.preds.push((r) => vs.includes(r[c]));
    return this;
  }
  private cmp(c: string, v: unknown, ok: (d: number) => boolean): this {
    const key = (x: unknown) => (c === "created_at" ? Date.parse(String(x)) : String(x));
    this.preds.push((r) => {
      const a = key(r[c]);
      const b = key(v);
      return ok(a < b ? -1 : a > b ? 1 : 0);
    });
    return this;
  }
  gt(c: string, v: unknown): this {
    return this.cmp(c, v, (d) => d > 0);
  }
  gte(c: string, v: unknown): this {
    return this.cmp(c, v, (d) => d >= 0);
  }
  lt(c: string, v: unknown): this {
    return this.cmp(c, v, (d) => d < 0);
  }
  lte(c: string, v: unknown): this {
    return this.cmp(c, v, (d) => d <= 0);
  }
  order(c: string): this {
    this.orderCol = c;
    return this;
  }
  range(a: number, b: number): this {
    assert.ok(b - a + 1 <= MAX_ROWS, `range ${a}-${b} 이 ${MAX_ROWS} 행을 넘는다`);
    this.from = a;
    this.to = b;
    return this;
  }
  then<A, B = never>(
    f?: ((v: { data: Row[]; error: null }) => A | PromiseLike<A>) | null,
    r?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    let hit = (this.tables[this.table] ?? []).filter((x) => this.preds.every((p) => p(x)));
    const col = this.orderCol;
    if (col) hit = [...hit].sort((x, y) => (String(x[col]) < String(y[col]) ? -1 : String(x[col]) > String(y[col]) ? 1 : 0));
    hit = hit.slice(this.from, this.to + 1).slice(0, MAX_ROWS);
    return Promise.resolve({ data: hit, error: null as null }).then(f, r);
  }
}

// ── 장면 ─────────────────────────────────────────────────
const NOW_A = new Date("2027-02-01T00:00:00Z"); // 일괄 시각 전, 시행 50일쯤 뒤(40일 전 가입도 시행 뒤)
const NOW_B = new Date(BULK_CLEANUP_AT.getTime() + DAY); // 일괄 시각 뒤
const OLD = new Date(CONSENT_EFFECTIVE_AT.getTime() - 30 * DAY).toISOString(); // 시행 전 가입(기존 회원)
const ago = (now: Date, days: number) => new Date(now.getTime() - days * DAY).toISOString();

type World = {
  tables: Record<string, Row[]>;
  paid: Set<string>;
  failing: Set<string>;
  withdrawn: string[];
  cleared: { id: string; kind: string }[];
  payChecks: string[];
  clock: number;
  /** 탈퇴 한 번에 흐르는 시간(ms) */
  withdrawTakes: number;
};

function world(): World {
  return {
    tables: { users: [], user_consents: [], consent_cleanups: [] },
    paid: new Set(),
    failing: new Set(),
    withdrawn: [],
    cleared: [],
    payChecks: [],
    clock: 0,
    withdrawTakes: 0,
  };
}
let seq = 0;
function addUser(w: World, createdAt: string, opts: { consented?: boolean; paid?: boolean } = {}): string {
  const id = `u-${String(++seq).padStart(6, "0")}`;
  w.tables.users.push({ id, created_at: createdAt });
  if (opts.consented) {
    for (const item of REQUIRED_ITEMS) {
      w.tables.user_consents.push({
        id: w.tables.user_consents.length + 1,
        user_id: id,
        item,
        version: CONSENT_VERSIONS[item],
        action: "granted",
        created_at: createdAt,
      });
    }
  }
  if (opts.paid) w.paid.add(id);
  return id;
}

function deps(w: World, enabled = true): CleanupDeps {
  const db = { from: (t: string) => new Query(w.tables, t) } as unknown as SupabaseClient;
  return {
    db,
    enabled,
    clock: () => w.clock,
    hasPaymentHistory: async (_db, id) => {
      w.payChecks.push(id);
      return w.paid.has(id);
    },
    withdrawUser: async (id) => {
      w.clock += w.withdrawTakes;
      if (w.failing.has(id)) return { ok: false, status: 503, error: "unlink failed" };
      w.withdrawn.push(id);
      w.tables.users = w.tables.users.filter((u) => u.id !== id);
      return { ok: true };
    },
    deleteConversations: async (_db, id, kind) => {
      w.cleared.push({ id, kind });
      w.tables.consent_cleanups.push({ user_id: id, kind });
      return { deleted: true };
    },
  };
}

// ── (a) 신규 미동의 7일 ───────────────────────────────────
test("가입 8일·미동의·결제 없음 → withdrawUser 1회", async () => {
  const w = world();
  const id = addUser(w, ago(NOW_A, 8));
  const r = await cleanupUnconsented(deps(w), NOW_A);
  assert.deepEqual(w.withdrawn, [id]);
  assert.equal(r.withdrawn, 1);
  assert.equal(r.withdrawCandidates, 1);
  assert.equal(r.executed, true);
});

test("가입 8일·미동의·결제 있음 → 아무것도 안 함", async () => {
  const w = world();
  addUser(w, ago(NOW_A, 8), { paid: true });
  const r = await cleanupUnconsented(deps(w), NOW_A);
  assert.deepEqual(w.withdrawn, []);
  assert.equal(r.withdrawn, 0);
  assert.equal(r.withdrawCandidates, 0);
});

test("가입 6일 → 아무것도 안 함", async () => {
  const w = world();
  addUser(w, ago(NOW_A, 6));
  const r = await cleanupUnconsented(deps(w), NOW_A);
  assert.deepEqual(w.withdrawn, []);
  assert.deepEqual(w.payChecks, []);
  assert.equal(r.withdrawn, 0);
});

test("동의한 회원 → 아무것도 안 함(신규·기존 둘 다)", async () => {
  const w = world();
  addUser(w, ago(NOW_B, 8), { consented: true });
  addUser(w, OLD, { consented: true });
  const r = await cleanupUnconsented(deps(w), NOW_B);
  assert.deepEqual(w.withdrawn, []);
  assert.deepEqual(w.cleared, []);
  assert.deepEqual(w.payChecks, []);
  assert.equal(r.withdrawn + r.conversationsCleared, 0);
});

test("가입 40일(되돌아보는 창 밖) → 손대지 않는다", async () => {
  const w = world();
  addUser(w, ago(NOW_A, 40));
  const r = await cleanupUnconsented(deps(w), NOW_A);
  assert.ok(Date.parse(ago(NOW_A, 40)) > CONSENT_EFFECTIVE_AT.getTime(), "장면 전제: 시행 뒤 가입");
  assert.deepEqual(w.withdrawn, []);
  assert.deepEqual(w.payChecks, []);
  assert.equal(r.withdrawCandidates, 0);
});

test("시행 전 가입한 기존 회원은 미동의여도 탈퇴시키지 않는다", async () => {
  const w = world();
  addUser(w, OLD);
  await cleanupUnconsented(deps(w), NOW_A);
  assert.deepEqual(w.withdrawn, []);
});

test("withdrawUser 가 {ok:false} → 실패로 세고 탈퇴로 안 센다", async () => {
  const w = world();
  const bad = addUser(w, ago(NOW_A, 8));
  const good = addUser(w, ago(NOW_A, 9));
  w.failing.add(bad);
  const r = await cleanupUnconsented(deps(w), NOW_A);
  assert.deepEqual(w.withdrawn, [good]);
  assert.equal(r.withdrawn, 1);
  assert.equal(r.withdrawFailed, 1);
  // 다음 날 다시 시도된다
  w.failing.clear();
  const r2 = await cleanupUnconsented(deps(w), new Date(NOW_A.getTime() + DAY));
  assert.equal(r2.withdrawn, 1);
  assert.deepEqual(w.withdrawn, [good, bad]);
});

test("한 번에 최대 50명 탈퇴", async () => {
  const w = world();
  for (let i = 0; i < 60; i++) addUser(w, ago(NOW_A, 8));
  const r = await cleanupUnconsented(deps(w), NOW_A);
  assert.equal(w.withdrawn.length, 50);
  assert.equal(r.withdrawn, 50);
  assert.equal(r.stoppedEarly, true);
  const r2 = await cleanupUnconsented(deps(w), NOW_A);
  assert.equal(r2.withdrawn, 10);
  assert.equal(r2.stoppedEarly, false);
});

test("시간 예산(약 40초)을 넘기면 사람 사이에서 멈추고 한 만큼 보고한다", async () => {
  const w = world();
  for (let i = 0; i < 10; i++) addUser(w, ago(NOW_A, 8));
  w.withdrawTakes = 15_000;
  const r = await cleanupUnconsented(deps(w), NOW_A);
  assert.equal(r.withdrawn, 3); // 0·15·30초에 시작, 45초째엔 시작하지 않는다
  assert.equal(r.stoppedEarly, true);
});

// ── (b) 시행 3개월 일괄 대화 삭제 ─────────────────────────
test("일괄 시각 전 → 대화 삭제 0", async () => {
  const w = world();
  addUser(w, OLD);
  const r = await cleanupUnconsented(deps(w), new Date(BULK_CLEANUP_AT.getTime() - DAY));
  assert.deepEqual(w.cleared, []);
  assert.equal(r.conversationsCleared, 0);
});

test('일괄 시각 뒤·기존 미동의 → deleteConversations("bulk") 1회, 다음 날 다시 돌려도 0', async () => {
  const w = world();
  const id = addUser(w, OLD);
  const r = await cleanupUnconsented(deps(w), NOW_B);
  assert.deepEqual(w.cleared, [{ id, kind: "bulk" }]);
  assert.equal(r.conversationsCleared, 1);
  const r2 = await cleanupUnconsented(deps(w), new Date(NOW_B.getTime() + DAY));
  assert.equal(r2.conversationsCleared, 0);
  assert.equal(w.cleared.length, 1);
});

test("거부로 이미 대화를 지운 회원은 일괄로 다시 지우지 않는다", async () => {
  const w = world();
  const id = addUser(w, OLD);
  w.tables.consent_cleanups.push({ user_id: id, kind: "refused" });
  const r = await cleanupUnconsented(deps(w), NOW_B);
  assert.deepEqual(w.cleared, []);
  assert.equal(r.bulkCandidates, 0);
});

test("일괄은 한 번에 최대 200명", async () => {
  const w = world();
  for (let i = 0; i < 250; i++) addUser(w, OLD);
  const r = await cleanupUnconsented(deps(w), NOW_B);
  assert.equal(r.conversationsCleared, 200);
  const r2 = await cleanupUnconsented(deps(w), NOW_B);
  assert.equal(r2.conversationsCleared, 50);
});

test("1000행을 넘어도 끝까지 본다(회원·동의 기록 둘 다 나눠 읽는다)", async () => {
  const w = world();
  for (let i = 0; i < 1200; i++) addUser(w, OLD, { consented: true });
  for (let i = 0; i < 3; i++) addUser(w, OLD);
  const r = await cleanupUnconsented(deps(w, false), NOW_B);
  assert.equal(r.bulkCandidates, 3);
  assert.deepEqual(w.cleared, []);
});

// ── 스위치 ───────────────────────────────────────────────
test("스위치 꺼짐 → 건수만 세고 지우지 않는다", async () => {
  const w = world();
  addUser(w, ago(NOW_B, 8));
  addUser(w, ago(NOW_B, 9), { paid: true });
  addUser(w, OLD);
  addUser(w, OLD);
  const r = await cleanupUnconsented(deps(w, false), NOW_B);
  assert.deepEqual(w.withdrawn, []);
  assert.deepEqual(w.cleared, []);
  assert.deepEqual(r, {
    executed: false,
    withdrawn: 0,
    withdrawFailed: 0,
    conversationsCleared: 0,
    withdrawCandidates: 1,
    bulkCandidates: 2,
    stoppedEarly: false,
  });
});

test("시행 전에는 아무것도 하지 않는다", async () => {
  const w = world();
  addUser(w, OLD);
  const r = await cleanupUnconsented(deps(w), new Date(CONSENT_EFFECTIVE_AT.getTime() - DAY));
  assert.equal(r.withdrawCandidates + r.bulkCandidates, 0);
  assert.deepEqual(w.withdrawn, []);
});
