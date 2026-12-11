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
    private readonly onRead: (table: string, hits: number) => void,
    private readonly ranges: number[],
  ) {}
  select(): this {
    return this;
  }
  eq(c: string, v: unknown): this {
    this.preds.push((r) => r[c] === v);
    return this;
  }
  in(c: string, vs: unknown[]): this {
    assert.ok(vs.length <= 100, `.in() 에 ${vs.length}개 — uuid 가 URL 에 들어간다`);
    this.preds.push((r) => vs.includes(r[c]));
    return this;
  }
  private cmp(c: string, v: unknown, ok: (d: number) => boolean): this {
    const key = (x: unknown) => (c === "created_at" ? Date.parse(String(x)) : typeof x === "number" ? x : String(x));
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
    this.ranges.push(a);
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
    const k = (v: unknown) => (typeof v === "number" ? v : String(v));
    if (col) hit = [...hit].sort((x, y) => (k(x[col]) < k(y[col]) ? -1 : k(x[col]) > k(y[col]) ? 1 : 0));
    hit = hit.slice(this.from, this.to + 1).slice(0, MAX_ROWS);
    this.onRead(this.table, hit.length); // 읽은 뒤에 다른 요청이 끼어든 것처럼(동의·삭제) 표를 바꿀 수 있다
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
  startedAt: number;
  /** 탈퇴 한 번에 흐르는 시간(ms) */
  withdrawTakes: number;
  /** 이 회원들은 탈퇴·대화 삭제 호출이 던진다 */
  throwing: Set<string>;
  errors: { userId: string; severity: unknown }[];
  onRead: (table: string, hits: number) => void;
  /** user_consents 조회의 range 시작값들 */
  consentRanges: number[];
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
    startedAt: 0,
    withdrawTakes: 0,
    throwing: new Set(),
    errors: [],
    onRead: () => {},
    consentRanges: [],
  };
}
function grant(w: World, id: string, version?: string) {
  for (const item of REQUIRED_ITEMS) {
    w.tables.user_consents.push({
      id: w.tables.user_consents.length + 1,
      user_id: id,
      item,
      version: version ?? CONSENT_VERSIONS[item],
      action: "granted",
      created_at: new Date(Date.parse("2026-12-20T00:00:00Z") + w.tables.user_consents.length * 1000).toISOString(),
    });
  }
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
  const db = {
    from: (t: string) => new Query(w.tables, t, (table, hits) => w.onRead(table, hits), t === "user_consents" ? w.consentRanges : []),
  } as unknown as SupabaseClient;
  return {
    db,
    enabled,
    clock: () => w.clock,
    startedAt: w.startedAt,
    logError: async (_err, ctx) => {
      w.errors.push({ userId: ctx.userId, severity: ctx.extra.severity });
    },
    hasPaymentHistory: async (_db, id) => {
      w.payChecks.push(id);
      return w.paid.has(id);
    },
    withdrawUser: async (id) => {
      w.clock += w.withdrawTakes;
      if (w.throwing.has(id)) throw new Error("boom");
      if (w.failing.has(id)) return { ok: false, status: 503, error: "unlink failed" };
      w.withdrawn.push(id);
      w.tables.users = w.tables.users.filter((u) => u.id !== id);
      return { ok: true };
    },
    deleteConversations: async (_db, id, kind) => {
      if (w.throwing.has(id)) throw new Error("canceling statement due to statement timeout");
      w.cleared.push({ id, kind });
      // 실제처럼 user_id 키로 덮어쓴다. 정리 시각은 장면의 어느 기록보다 뒤
      w.tables.consent_cleanups = w.tables.consent_cleanups.filter((c) => c.user_id !== id);
      w.tables.consent_cleanups.push({ user_id: id, kind, done_at: "2100-01-01T00:00:00Z" });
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
    clearFailed: 0,
    withdrawCandidates: 1,
    bulkCandidates: 2,
    refusalRetried: 0,
    refusalRetryFailed: 0,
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

// ── Fix round 1 ─────────────────────────────────────────
test("시간 예산은 크론 요청 시작부터 잰다(파기 RPC 에 쓴 시간 포함)", async () => {
  const w = world();
  for (let i = 0; i < 10; i++) addUser(w, ago(NOW_A, 8));
  w.startedAt = 0;
  w.clock = 30_000; // 파기에 30초 썼다
  w.withdrawTakes = 15_000;
  const r = await cleanupUnconsented(deps(w), NOW_A);
  assert.equal(r.withdrawn, 1);
  assert.equal(r.stoppedEarly, true);
});

test("페이지를 읽은 뒤 결제 확인 사이에 동의했으면 탈퇴시키지 않는다(직전 재확인)", async () => {
  const w = world();
  const id = addUser(w, ago(NOW_A, 8));
  const d = deps(w);
  const pay = d.hasPaymentHistory;
  d.hasPaymentHistory = async (db, uid) => {
    grant(w, uid); // 다른 요청이 그 사이 동의를 기록
    return pay(db, uid);
  };
  const r = await cleanupUnconsented(d, NOW_A);
  assert.deepEqual(w.withdrawn, []);
  assert.equal(r.withdrawn, 0);
  assert.ok(w.tables.users.some((u) => u.id === id));
});

test("페이지를 읽은 뒤 대화 삭제 전에 동의했으면 지우지 않는다(직전 재확인)", async () => {
  const w = world();
  const id = addUser(w, OLD);
  w.onRead = (table) => {
    if (table === "consent_cleanups") grant(w, id);
  };
  const r = await cleanupUnconsented(deps(w), NOW_B);
  assert.deepEqual(w.cleared, []);
  assert.equal(r.conversationsCleared, 0);
});

test("동의 기록은 id 로 이어 읽는다 — 읽는 사이 앞쪽 행이 지워져도 뒤 회원 기록을 건너뛰지 않는다", async () => {
  const w = world();
  // 회원 100명(한 묶음) × 기록 12개(거부 9 → 동의 3) = 1200행 → 두 쪽으로 나뉜다
  const ids: string[] = [];
  for (let m = 0; m < 100; m++) ids.push(addUser(w, OLD));
  let n = 0;
  for (const id of ids) {
    for (const action of ["refused", "refused", "refused", "granted"]) {
      for (const item of REQUIRED_ITEMS) {
        n++;
        w.tables.user_consents.push({
          id: n,
          user_id: id,
          item,
          version: CONSENT_VERSIONS[item],
          action,
          created_at: new Date(Date.parse("2026-12-20T00:00:00Z") + n * 1000).toISOString(),
        });
      }
    }
  }
  let first = true;
  w.onRead = (table, hits) => {
    // 동의 기록을 처음 실제로 읽은 쪽(1000행) 직후 — (c) 거부 재삭제의 조회는 30일 밖이라 0행이고 건너뛴다
    if (table !== "user_consents" || !first || hits === 0) return;
    first = false;
    // 첫 쪽을 읽은 직전 — 다른 요청이 맨 앞 회원을 탈퇴시켜 그 기록 12행이 CASCADE 로 사라진다
    w.tables.user_consents = w.tables.user_consents.filter((c) => c.user_id !== ids[0]);
  };
  const r = await cleanupUnconsented(deps(w, false), NOW_B);
  assert.equal(r.bulkCandidates, 0);
  assert.ok(w.consentRanges.every((from) => from === 0), "offset 으로 읽지 않는다");
});

test("옛 버전으로 전부 동의한 회원은 지우지 않는다(정리는 버전을 안 본다)", async () => {
  const w = world();
  const fresh = addUser(w, ago(NOW_B, 8));
  const old = addUser(w, OLD);
  grant(w, fresh, "2020-01-01");
  grant(w, old, "2020-01-01");
  const r = await cleanupUnconsented(deps(w), NOW_B);
  assert.deepEqual(w.withdrawn, []);
  assert.deepEqual(w.cleared, []);
  assert.equal(r.withdrawCandidates + r.bulkCandidates, 0);
});

test("가입 때 동의하고 나중에 마이에서 민감정보 동의를 끈 신규 회원은 탈퇴시키지 않는다", async () => {
  const w = world();
  const id = addUser(w, ago(NOW_A, 8));
  grant(w, id);
  w.tables.user_consents.push({
    id: w.tables.user_consents.length + 1,
    user_id: id,
    item: "sensitive",
    version: CONSENT_VERSIONS.sensitive,
    action: "refused",
    created_at: ago(NOW_A, 1),
  });
  const r = await cleanupUnconsented(deps(w), NOW_A);
  assert.deepEqual(w.withdrawn, []);
  assert.equal(r.withdrawCandidates, 0);
});

test("가입 동의 없이 거부만 한 신규 회원은 7일 뒤 탈퇴시킨다", async () => {
  const w = world();
  const id = addUser(w, ago(NOW_A, 8));
  w.tables.user_consents.push({
    id: w.tables.user_consents.length + 1,
    user_id: id,
    item: "sensitive",
    version: CONSENT_VERSIONS.sensitive,
    action: "refused",
    created_at: ago(NOW_A, 8),
  });
  await cleanupUnconsented(deps(w), NOW_A);
  assert.deepEqual(w.withdrawn, [id]);
});

test("옛 버전 동의 뒤 최신 기록이 거부면 미동의로 본다", async () => {
  const w = world();
  const id = addUser(w, OLD);
  grant(w, id, "2020-01-01");
  w.tables.user_consents.push({
    id: w.tables.user_consents.length + 1,
    user_id: id,
    item: "sensitive",
    version: CONSENT_VERSIONS.sensitive,
    action: "refused",
    created_at: "2027-01-05T00:00:00Z",
  });
  const r = await cleanupUnconsented(deps(w), NOW_B);
  assert.equal(r.conversationsCleared, 1);
});

test("한 회원의 대화 삭제가 던져도 나머지는 지우고, 실패로 세고 기록한다", async () => {
  const w = world();
  const a = addUser(w, OLD);
  const bad = addUser(w, OLD);
  const c = addUser(w, OLD);
  w.throwing.add(bad);
  const r = await cleanupUnconsented(deps(w), NOW_B);
  assert.deepEqual(w.cleared.map((x) => x.id), [a, c]);
  assert.equal(r.conversationsCleared, 2);
  assert.equal(r.clearFailed, 1);
  assert.deepEqual(w.errors, [{ userId: bad, severity: "CONSENT_CLEANUP_CLEAR_FAILED" }]);
});

test("탈퇴 호출이 던져도 그 회원만 실패로 세고 이어 간다", async () => {
  const w = world();
  const bad = addUser(w, ago(NOW_A, 8));
  const good = addUser(w, ago(NOW_A, 8));
  w.throwing.add(bad);
  const r = await cleanupUnconsented(deps(w), NOW_A);
  assert.deepEqual(w.withdrawn, [good]);
  assert.equal(r.withdrawFailed, 1);
  assert.deepEqual(w.errors, [{ userId: bad, severity: "CONSENT_CLEANUP_WITHDRAW_THREW" }]);
});

test("연달아 5명 실패하면 멈춘다(일괄 단계도 안 돈다)", async () => {
  const w = world();
  for (let i = 0; i < 8; i++) w.failing.add(addUser(w, ago(NOW_B, 8)));
  addUser(w, OLD);
  const r = await cleanupUnconsented(deps(w), NOW_B);
  assert.equal(r.withdrawFailed, 5);
  assert.equal(r.stoppedEarly, true);
  assert.deepEqual(w.cleared, []);
});

test("일괄 단계에서 연달아 5명 실패하면 멈춘다", async () => {
  const w = world();
  for (let i = 0; i < 8; i++) w.throwing.add(addUser(w, OLD));
  const r = await cleanupUnconsented(deps(w), NOW_B);
  assert.equal(r.clearFailed, 5);
  assert.equal(r.stoppedEarly, true);
});

test("실패가 중간에 끊기면(성공 사이) 멈추지 않는다", async () => {
  const w = world();
  for (let i = 0; i < 12; i++) {
    const id = addUser(w, OLD);
    if (i % 3 !== 0) w.throwing.add(id);
  }
  const r = await cleanupUnconsented(deps(w), NOW_B);
  assert.equal(r.conversationsCleared, 4);
  assert.equal(r.clearFailed, 8);
  assert.equal(r.stoppedEarly, false);
});

// ── (c) 거부했는데 대화 삭제가 실패한 채 남은 회원 ─────────────
function refuseAt(w: World, id: string, at: string, action: "refused" | "granted" = "refused") {
  w.tables.user_consents.push({
    id: w.tables.user_consents.length + 1,
    user_id: id,
    item: "sensitive",
    version: CONSENT_VERSIONS.sensitive,
    action,
    created_at: at,
  });
}

test("(c) 거부 뒤 정리 기록이 없으면 스위치가 꺼져 있어도 대화를 다시 지운다(refused)", async () => {
  const w = world();
  const id = addUser(w, OLD);
  grant(w, id);
  refuseAt(w, id, ago(NOW_A, 3));
  const r = await cleanupUnconsented(deps(w, false), NOW_A);
  assert.deepEqual(w.cleared, [{ id, kind: "refused" }]);
  assert.equal(r.refusalRetried, 1);
  // 다음 날 다시 돌려도 이미 지웠으니 0
  w.cleared = [];
  const r2 = await cleanupUnconsented(deps(w, false), NOW_A);
  assert.deepEqual(w.cleared, []);
  assert.equal(r2.refusalRetried, 0);
});

test("(c) 정리 기록이 거부보다 앞이면(예전 일괄 정리) 다시 지운다", async () => {
  const w = world();
  const id = addUser(w, OLD);
  grant(w, id);
  w.tables.consent_cleanups.push({ user_id: id, kind: "bulk", done_at: ago(NOW_A, 10) });
  refuseAt(w, id, ago(NOW_A, 3));
  await cleanupUnconsented(deps(w, false), NOW_A);
  assert.deepEqual(w.cleared, [{ id, kind: "refused" }]);
});

test("(c) 거부 뒤에 지운 회원, 다시 동의한 회원, 30일 넘은 거부는 건드리지 않는다", async () => {
  const w = world();
  const cleared = addUser(w, OLD);
  grant(w, cleared);
  refuseAt(w, cleared, ago(NOW_A, 3));
  w.tables.consent_cleanups.push({ user_id: cleared, kind: "refused", done_at: ago(NOW_A, 2) });
  const regranted = addUser(w, OLD);
  grant(w, regranted);
  refuseAt(w, regranted, ago(NOW_A, 3));
  refuseAt(w, regranted, ago(NOW_A, 2), "granted");
  const stale = addUser(w, OLD);
  grant(w, stale);
  refuseAt(w, stale, ago(NOW_A, 31));
  const r = await cleanupUnconsented(deps(w, false), NOW_A);
  assert.deepEqual(w.cleared, []);
  assert.equal(r.refusalRetried, 0);
});

test("(c) 다시 지우기가 던지면 실패로 세고 기록한다", async () => {
  const w = world();
  const id = addUser(w, OLD);
  grant(w, id);
  refuseAt(w, id, ago(NOW_A, 3));
  w.throwing.add(id);
  const r = await cleanupUnconsented(deps(w, false), NOW_A);
  assert.equal(r.refusalRetryFailed, 1);
  assert.deepEqual(w.errors, [{ userId: id, severity: "CONSENT_REFUSAL_RETRY_FAILED" }]);
});

test("(c) 정리가 거부보다 뒤여도 상담 대화나 위기 기록이 남아 있으면 다시 지운다 — 시각은 안 본다(삭제 도중 저장된 것 포함)", async () => {
  const w = world();
  const viaMessage = addUser(w, OLD);
  const viaAlert = addUser(w, OLD);
  const clean = addUser(w, OLD);
  for (const id of [viaMessage, viaAlert, clean]) {
    grant(w, id);
    refuseAt(w, id, ago(NOW_A, 3));
    w.tables.consent_cleanups.push({ user_id: id, kind: "refused", done_at: ago(NOW_A, 2) });
  }
  w.tables.readings = [
    { id: "rm", user_id: viaMessage, emotion_tag: null },
    { id: "rf", user_id: clean, emotion_tag: "fortune:saju_full" },
  ];
  w.tables.messages = [
    { id: 1, reading_id: "rm", created_at: ago(NOW_A, 2.5) }, // 정리 시각보다 앞(삭제 도중 저장)
    { id: 3, reading_id: "rf", created_at: ago(NOW_A, 1) }, // 운세 리포트는 지울 대상이 아니다
  ];
  w.tables.sensitive_alerts = [{ id: 1, user_id: viaAlert, created_at: ago(NOW_A, 1) }];
  const r = await cleanupUnconsented(deps(w, false), NOW_A);
  assert.deepEqual(w.cleared.map((c) => c.id).sort(), [viaMessage, viaAlert].sort());
  assert.equal(r.refusalRetried, 2);
});

test("(c) 대화 없이 고민 글(question·next_reco)만 남은 상담도 다시 지운다 — 운세 리포트의 질문은 대상 아님", async () => {
  const w = world();
  const viaQuestion = addUser(w, OLD);
  const viaReco = addUser(w, OLD);
  const clean = addUser(w, OLD);
  for (const id of [viaQuestion, viaReco, clean]) {
    grant(w, id);
    refuseAt(w, id, ago(NOW_A, 3));
    w.tables.consent_cleanups.push({ user_id: id, kind: "refused", done_at: ago(NOW_A, 2) });
  }
  w.tables.readings = [
    { id: "rq", user_id: viaQuestion, emotion_tag: null, question: "고민 글", next_reco: null }, // 동의 확인 직후 철회가 낀 상담 시작
    { id: "rr", user_id: viaReco, emotion_tag: null, question: null, next_reco: { question: "다음 고민" } },
    { id: "rc", user_id: clean, emotion_tag: null, question: null, next_reco: null },
    { id: "rf", user_id: clean, emotion_tag: "fortune:saju_full", question: "운세 리포트", next_reco: null },
  ];
  const r = await cleanupUnconsented(deps(w, false), NOW_A);
  assert.deepEqual(w.cleared.map((c) => c.id).sort(), [viaQuestion, viaReco].sort());
  assert.equal(r.refusalRetried, 2);
});

test("(c) 확인 조회에도 시간 예산을 본다 — 넘으면 다음 회원을 지우지 않고 멈춘다", async () => {
  const w = world();
  const first = addUser(w, OLD);
  const second = addUser(w, OLD);
  for (const id of [first, second]) {
    grant(w, id);
    refuseAt(w, id, ago(NOW_A, 3));
    w.tables.consent_cleanups.push({ user_id: id, kind: "refused", done_at: ago(NOW_A, 2) });
  }
  w.tables.sensitive_alerts = [
    { id: 1, user_id: first, created_at: ago(NOW_A, 1) },
    { id: 2, user_id: second, created_at: ago(NOW_A, 1) },
  ];
  w.onRead = (table) => {
    if (table === "sensitive_alerts") w.clock += 30_000; // 느린 DB
  };
  const r = await cleanupUnconsented(deps(w, false), NOW_A);
  assert.deepEqual(w.cleared.map((c) => c.id), [first]);
  assert.equal(r.stoppedEarly, true);
});

test("(c) 확인 조회 도중 다시 동의했으면(새 상담 시작) 지우지 않는다", async () => {
  const w = world();
  const id = addUser(w, OLD);
  grant(w, id);
  refuseAt(w, id, ago(NOW_A, 3));
  w.tables.consent_cleanups.push({ user_id: id, kind: "refused", done_at: ago(NOW_A, 2) });
  w.tables.readings = [{ id: "new", user_id: id, emotion_tag: null }];
  w.onRead = (table) => {
    // 남은 대화를 보는 사이 다시 동의하고 새 상담 메시지를 저장했다
    if (table === "sensitive_alerts" && !w.tables.messages) {
      refuseAt(w, id, ago(NOW_A, 0.5), "granted");
      w.tables.messages = [{ id: 1, reading_id: "new", created_at: ago(NOW_A, 0.4) }];
    }
  };
  const r = await cleanupUnconsented(deps(w, false), NOW_A);
  assert.deepEqual(w.cleared, []);
  assert.equal(r.refusalRetried, 0);
});

