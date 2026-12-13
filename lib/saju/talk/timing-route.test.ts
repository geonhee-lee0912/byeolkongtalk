// 시기 더 짚기 구매 라우트 계약 — 별이 나가는 경로라 실제 라우트를 가짜 DB 위에서 돌린다(두 요청은 gate 로 끼워 넣는다).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { NextRequest } from "next/server";
import type * as Fakes from "./timing-route.fakes.ts";
import type { Row, World } from "../../tarot/clarifier-race.fakes.ts";
import { CLARIFIER_COST } from "../../upsell.ts";

type ResolveResult = { url: string; format?: string | null; shortCircuit?: boolean };
type RegisterHooks = (hooks: {
  resolve: (
    specifier: string,
    context: unknown,
    nextResolve: (specifier: string, context?: unknown) => ResolveResult,
  ) => ResolveResult;
}) => unknown;
const registerHooks = (nodeModule as unknown as { registerHooks?: RegisterHooks }).registerHooks;

const FAKES_URL = new URL("./timing-route.fakes.ts", import.meta.url).href;
const FAKED = [
  "/lib/supabase.ts",
  "/lib/session.ts",
  "/lib/stars.ts",
  "/lib/logger.ts",
  "/lib/consent/require.ts",
  "/lib/saju/talk/open.ts",
];

type Route = { POST: (request: NextRequest) => Promise<Response>; fakes: typeof Fakes };
let loaded: Promise<Route> | null = null;
function load(): Promise<Route> {
  loaded ??= (async () => {
    registerHooks!({
      resolve(specifier, context, nextResolve) {
        const r = nextResolve(specifier, context);
        return FAKED.some((suffix) => r.url.endsWith(suffix)) ? { ...r, url: FAKES_URL } : r;
      },
    });
    const fakes = (await import(FAKES_URL)) as typeof Fakes;
    const { POST } = await import("@/app/api/consultations/saju/timing/route");
    return { POST, fakes };
  })();
  return loaded;
}

const USER = "u1";
const READING_ID = "r1";

const reading = (extra: Row = {}): Row => ({
  id: READING_ID,
  user_id: USER,
  consultation_type: "saju",
  saju_product: "talk_light",
  spread_type: null,
  extra_turns: 0,
  clarifier_count: 0,
  has_sensitive: false,
  ...extra,
});
const assistant = (n: number, last: string): Row[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `m${i + 1}`,
    reading_id: READING_ID,
    role: "assistant",
    content: i === n - 1 ? last : `답 ${i + 1}`,
    created_at: `2026-12-13T00:00:${String(i + 1).padStart(2, "0")}Z`,
  }));

interface Setup {
  row?: Row;
  messages?: Row[];
  balance?: number;
  /** 차감 직전에 잔액을 이 값으로 바꾼다(잔액 확인은 통과했는데 차감 때 모자란 경합) */
  balanceAtSpend?: number;
  open?: boolean;
  spendError?: boolean;
  bodies?: unknown[];
}

const makeRequest = (body: unknown) =>
  new NextRequest("http://localhost/api/consultations/saju/timing", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

type Outcome = { status: number; body: Record<string, unknown> };

/** 요청이 둘 이상이면 DB 호출 앞에서 번갈아 한 걸음씩 — 둘 다 읽고 나서 쓰는 가장 나쁜 순서가 된다 */
async function run(s: Setup) {
  const { POST, fakes } = await load();
  fakes.flags.open = s.open ?? true;
  const waiting = new Map<number, () => void>();
  const world: World = {
    tables: { readings: [s.row ?? reading()], messages: structuredClone(s.messages ?? assistant(2, "그냥 답이야.")) },
    balances: { [USER]: s.balance ?? 100 },
    spends: [],
    errors: [],
    warns: [],
    spendError: s.spendError,
    gate: (reqId, op) => {
      if (op === "spend" && s.balanceAtSpend !== undefined) world.balances[USER] = s.balanceAtSpend;
      return new Promise<void>((go) => void waiting.set(reqId, go));
    },
  };
  fakes.setWorld(world);
  const bodies = s.bodies ?? [{ readingId: READING_ID }];
  const outcomes: Outcome[] = [];
  const settled = new Set<number>();
  const runs = bodies.map((b, reqId) =>
    fakes.als
      .run({ reqId, userId: USER }, () => POST(makeRequest(b)))
      .then(async (res) => {
        outcomes[reqId] = { status: res.status, body: (await res.json()) as Record<string, unknown> };
      })
      .finally(() => settled.add(reqId)),
  );
  let turn = 0;
  try {
    for (let guard = 0; ; guard++) {
      for (let i = 0; waiting.size + settled.size !== runs.length; i++) {
        if (i > 10_000) throw new Error("요청이 DB 호출도 응답도 아닌 곳에서 멈췄다");
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
      if (waiting.size === 0) break;
      if (guard > 1000) throw new Error("무한 루프");
      const ids = [...waiting.keys()].sort((a, b) => a - b);
      const pick = ids[turn++ % ids.length];
      const go = waiting.get(pick)!;
      waiting.delete(pick);
      go();
    }
    await Promise.all(runs);
  } finally {
    fakes.setWorld(null);
  }
  return { outcomes, world, row: world.tables.readings[0] };
}

test("deep_rejected_no_spend", async () => {
  const r = await run({ row: reading({ saju_product: "talk_deep" }) });
  assert.equal(r.outcomes[0].status, 400);
  assert.equal(r.outcomes[0].body.error, "timing_not_offered");
  assert.equal(r.world.spends.length, 0);
  assert.equal(r.row.clarifier_count, 0);
});

test("year_timing_rejected_no_spend", async () => {
  const r = await run({ row: reading({ saju_product: "talk_timing", saju_data: { talk: { concern: "year" } } }) });
  assert.equal(r.outcomes[0].status, 400);
  assert.equal(r.outcomes[0].body.error, "timing_not_offered");
  assert.equal(r.world.spends.length, 0);
  assert.equal(r.row.clarifier_count, 0);
  // 다른 고민의 시기까지는 그대로 살 수 있다
  const love = await run({ row: reading({ saju_product: "talk_timing", saju_data: { talk: { concern: "love" } } }) });
  assert.equal(love.outcomes[0].status, 200);
});

test("second_purchase_rejected", async () => {
  const r = await run({ row: reading({ clarifier_count: 1 }) });
  assert.equal(r.outcomes[0].status, 400);
  assert.equal(r.outcomes[0].body.error, "timing_limit_reached");
  assert.equal(r.world.spends.length, 0);
  assert.equal(r.world.balances[USER], 100);
});

test("ended_rejected", async () => {
  const r = await run({ messages: assistant(3, "끝 인사야.\n\n[END]") });
  assert.equal(r.outcomes[0].status, 400);
  assert.equal(r.outcomes[0].body.error, "reading_already_ended");
  assert.equal(r.world.spends.length, 0);
  assert.equal(r.row.clarifier_count, 0);
});

test("concurrent_double_click_one_spend", async () => {
  const r = await run({ bodies: [{ readingId: READING_ID }, { readingId: READING_ID }] });
  const statuses = r.outcomes.map((o) => o.status).sort();
  assert.deepEqual(statuses, [200, 409]);
  const lost = r.outcomes.find((o) => o.status === 409)!;
  assert.equal(lost.body.error, "purchase_in_progress");
  assert.equal(r.world.spends.length, 1);
  assert.equal(r.world.balances[USER], 100 - CLARIFIER_COST);
  assert.equal(r.row.clarifier_count, 1);
});

test("insufficient_reverts_slot", async () => {
  const r = await run({ balance: 100, balanceAtSpend: 3 });
  assert.equal(r.outcomes[0].status, 402);
  assert.deepEqual(r.outcomes[0].body, { error: "Insufficient stars", code: "INSUFFICIENT_STARS", balance: 3, required: CLARIFIER_COST });
  assert.equal(r.row.clarifier_count, 0, "슬롯이 되돌려져야 한다");
  assert.equal(r.world.spends.length, 0);
});

test("insufficient_precheck_no_slot_touch", async () => {
  const r = await run({ balance: 4 });
  assert.equal(r.outcomes[0].status, 402);
  assert.equal(r.outcomes[0].body.code, "INSUFFICIENT_STARS");
  assert.equal(r.row.clarifier_count, 0);
});

test("happy_path_sets_count_and_spends_10", async () => {
  const r = await run({});
  assert.equal(r.outcomes[0].status, 200);
  assert.deepEqual(r.outcomes[0].body, { success: true, balance: 100 - CLARIFIER_COST });
  assert.equal(r.row.clarifier_count, 1);
  assert.equal(r.world.spends.length, 1);
  assert.equal(r.world.spends[0].amount, CLARIFIER_COST);
  assert.equal(r.world.spends[0].source, "saju_timing");
  assert.equal(r.world.spends[0].readingId, READING_ID);
});

test("closed_returns_410", async () => {
  const r = await run({ open: false });
  assert.equal(r.outcomes[0].status, 410);
  assert.equal(r.outcomes[0].body.code, "SERVICE_CLOSED");
  assert.equal(r.world.spends.length, 0);
});

test("not_owner_404_no_spend", async () => {
  const r = await run({ row: reading({ user_id: "someone-else" }) });
  assert.equal(r.outcomes[0].status, 404);
  assert.equal(r.world.spends.length, 0);
  assert.equal(r.row.clarifier_count, 0);
});

test("not_saju_talk_400", async () => {
  for (const row of [reading({ consultation_type: "tarot" }), reading({ saju_product: "basic" })]) {
    const r = await run({ row });
    assert.equal(r.outcomes[0].status, 400);
    assert.equal(r.outcomes[0].body.error, "not_saju_talk");
    assert.equal(r.world.spends.length, 0);
  }
});

test("bad_body_400", async () => {
  for (const b of [{}, { readingId: 5 }, "not json"]) {
    const r = await run({ bodies: [b] });
    assert.equal(r.outcomes[0].status, 400);
    assert.equal(r.world.spends.length, 0);
  }
});

test("spend_rpc_error_keeps_slot", async () => {
  const r = await run({ spendError: true });
  assert.equal(r.outcomes[0].status, 200);
  assert.equal(r.outcomes[0].body.success, true);
  assert.equal(r.row.clarifier_count, 1, "결과 불명이면 되돌리지 않는다");
  assert.equal(r.world.errors.length, 1);
  assert.match(String(r.world.errors[0].err), /spend_unknown_granted/);
});

test("sensitive_403_no_spend", async () => {
  const r = await run({ row: reading({ has_sensitive: true }) });
  assert.equal(r.outcomes[0].status, 403);
  assert.equal(r.world.spends.length, 0);
  assert.equal(r.row.clarifier_count, 0);
});
