// 사주톡 시작 라우트 계약 — 별이 나가는 경로라 실제 라우트를 돌린다. 세션·동의·스위치·DB·별만 ./start-route.fakes.ts 로 바꿔 끼운다.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { NextRequest } from "next/server";
import type * as Fakes from "./start-route.fakes.ts";

type ResolveResult = { url: string; format?: string | null; shortCircuit?: boolean };
type RegisterHooks = (hooks: {
  resolve: (
    specifier: string,
    context: unknown,
    nextResolve: (specifier: string, context?: unknown) => ResolveResult,
  ) => ResolveResult;
}) => unknown;
const registerHooks = (nodeModule as unknown as { registerHooks?: RegisterHooks }).registerHooks;

const FAKES_URL = new URL("./start-route.fakes.ts", import.meta.url).href;
const FAKED = [
  "/lib/session.ts",
  "/lib/supabase.ts",
  "/lib/stars.ts",
  "/lib/logger.ts",
  "/lib/consent/require.ts",
  "/lib/reading-dedupe.ts",
  "/lib/saju/talk/open.ts",
];

let loaded: Promise<typeof Fakes> | null = null;
function loadFakes(): Promise<typeof Fakes> {
  loaded ??= (async () => {
    registerHooks!({
      resolve(specifier, context, nextResolve) {
        const r = nextResolve(specifier, context);
        return FAKED.some((suffix) => r.url.endsWith(suffix)) ? { ...r, url: FAKES_URL } : r;
      },
    });
    return (await import(FAKES_URL)) as typeof Fakes;
  })();
  return loaded;
}

const post = (body: unknown) =>
  new NextRequest("http://localhost/api/consultations/saju/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const profile = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  user_id: "u1",
  display_name: id === "me" ? "나" : "상대",
  is_primary: id === "me",
  relation_type: id === "me" ? "self" : "partner",
  birth_date: "1992-03-14",
  birth_time: null,
  is_lunar_input: false,
  is_leap_month: false,
  gender: "female",
  ...extra,
});

async function setup(open = true) {
  const fakes = await loadFakes();
  fakes.reset();
  fakes.state.open = open;
  fakes.state.profiles = [profile("me"), profile("p2")];
  const { POST } = await import("@/app/api/consultations/saju/start/route");
  return { fakes, POST };
}

const base = { profileId: "me", concern: "love", depth: "light", question: "요즘 인연이 궁금해" };
const DB_OR_SPEND = /^(select|insert|delete):|spendStars|getStarBalance|findRecentDuplicateReading/;

test("closed_returns_410_before_db", async () => {
  const { fakes, POST } = await setup(false);
  const res = await POST(post(base));
  assert.equal(res.status, 410);
  assert.deepEqual(await res.json(), { error: "사주톡은 곧 열려", code: "SERVICE_CLOSED" });
  assert.deepEqual(fakes.state.calls.filter((c) => DB_OR_SPEND.test(c)), []);
});

test("consent_blocked_first", async () => {
  const { fakes, POST } = await setup(false);
  fakes.state.consentBlocked = true;
  const res = await POST(post(base));
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error, "consent_required");
  assert.ok(!fakes.state.calls.includes("sajuTalkClosedResponse"));
});

test("price_per_depth", async () => {
  for (const [depth, price] of [["light", 15], ["timing", 25], ["deep", 40]] as const) {
    const { fakes, POST } = await setup();
    const res = await POST(post({ ...base, depth }));
    assert.equal(res.status, 200, depth);
    assert.equal((await res.json()).cost, price);
    assert.equal(fakes.state.spends[0].amount, price);
    assert.equal(fakes.state.spends[0].opts.source, `saju_talk_${depth}`);
    const row = fakes.state.inserted[0];
    assert.equal(row.saju_product, `talk_${depth}`);
    assert.equal(row.stars_spent, price);
    assert.equal(row.emotion_tag, "saju_talk:love");
    assert.equal(row.consultation_type, "saju");
  }
});

test("partner_required_unless_null", async () => {
  const { fakes, POST } = await setup();
  const partnerBody = { ...base, concern: "partner" };
  let res = await POST(post(partnerBody));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, "partner_required");
  assert.equal(fakes.state.inserted.length, 0);

  res = await POST(post({ ...partnerBody, partnerProfileId: null }));
  assert.equal(res.status, 200);
  const data = fakes.state.inserted[0].saju_data as Record<string, unknown>;
  assert.equal("partner" in data, false);

  const again = await setup();
  res = await again.POST(post({ ...partnerBody, partnerProfileId: "p2" }));
  assert.equal(res.status, 200);
  const partner = (again.fakes.state.inserted[0].saju_data as { partner: { name: string; profileId: string } }).partner;
  assert.equal(partner.profileId, "p2");
  assert.equal(partner.name, "상대");
});

test("partner_without_birth_404_no_spend", async () => {
  const { fakes, POST } = await setup();
  fakes.state.profiles = [profile("me"), profile("p2", { birth_date: null })];
  const res = await POST(post({ ...base, concern: "partner", partnerProfileId: "p2" }));
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error, "profile_not_found");
  assert.equal(fakes.state.spends.length, 0);
  assert.equal(fakes.state.inserted.length, 0);
});

test("same_profile_400", async () => {
  const { fakes, POST } = await setup();
  const res = await POST(post({ ...base, concern: "partner", partnerProfileId: "me" }));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, "same_profile");
  assert.equal(fakes.state.spends.length, 0);
});

test("invalid_inputs_400", async () => {
  const { POST } = await setup();
  for (const [patch, code] of [
    [{ concern: "x" }, "invalid_concern"],
    [{ depth: "x" }, "invalid_depth"],
    [{ question: "   " }, "invalid_question"],
    [{ question: "가".repeat(501) }, "invalid_question"],
  ] as const) {
    const res = await POST(post({ ...base, ...patch }));
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, code);
  }
});

test("insufficient_402_no_insert", async () => {
  const { fakes, POST } = await setup();
  fakes.state.balance = 14;
  const res = await POST(post(base));
  assert.equal(res.status, 402);
  const j = await res.json();
  assert.equal(j.code, "INSUFFICIENT_STARS");
  assert.deepEqual([j.balance, j.required], [14, 15]);
  assert.equal(fakes.state.inserted.length, 0);
  assert.equal(fakes.state.spends.length, 0);
});

test("duplicate_returns_existing_without_insert_or_spend", async () => {
  const { fakes, POST } = await setup();
  fakes.state.dup = { id: "old-1", starsSpent: 15 };
  const res = await POST(post(base));
  assert.deepEqual(await res.json(), { id: "old-1", duplicate: true, cost: 15, balance: 1000 });
  assert.equal(fakes.state.inserted.length, 0);
  assert.equal(fakes.state.spends.length, 0);
});

test("insufficient_spend_deletes_row_402", async () => {
  const { fakes, POST } = await setup();
  fakes.state.spendOk = false;
  const res = await POST(post(base));
  assert.equal(res.status, 402);
  assert.equal(fakes.state.inserted.length, 1);
  assert.deepEqual(fakes.state.deleted, ["new-reading"]);
});

test("unknown_spend_keeps_reading_200", async () => {
  // 결과 불명(rpc_error 등) — 차감이 커밋됐을 수 있다: 행을 지우지 않고 열어 둔 채 ERROR 로그
  const { fakes, POST } = await setup();
  fakes.state.spendOk = false;
  fakes.state.spendReason = "rpc_error";
  const res = await POST(post(base));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { id: "new-reading", cost: 15, balance: 1000 });
  assert.deepEqual(fakes.state.deleted, []);
  assert.ok(!fakes.state.calls.includes("delete:readings"));
  const log = fakes.state.logs.find((l) => (l.ctx.extra as { stage?: string } | undefined)?.stage === "spend_unknown_granted");
  assert.ok(log, "spend_unknown_granted 로그");
  assert.match(log.message, /^spend_unknown_granted: rpc_error/);
  assert.equal((log.ctx.extra as { source: string }).source, "saju_talk_light");
});

test("duplicate_returned_even_when_balance_now_short", async () => {
  // 잔액이 값과 딱 맞던 사람의 재시도 — 이미 차감돼 잔액이 모자라도 402 가 아니라 기존 상담
  const { fakes, POST } = await setup();
  fakes.state.balance = 0;
  fakes.state.dup = { id: "old-1", starsSpent: 15 };
  const res = await POST(post(base));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { id: "old-1", duplicate: true, cost: 15, balance: 0 });
});

test("partner_id_malformed_400", async () => {
  const { fakes, POST } = await setup();
  for (const bad of [123, "", {}, true]) {
    const res = await POST(post({ ...base, concern: "partner", partnerProfileId: bad }));
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, "invalid_partner");
  }
  assert.equal(fakes.state.inserted.length, 0);
});

test("visit_same_stores_reference_only", async () => {
  const { fakes, POST } = await setup();
  fakes.state.prevReadings = [
    { id: "r-old", emotion_tag: null, question: "옛 상담", created_at: "2026-01-01T00:00:00Z" },
    { id: "r-prev", emotion_tag: "saju_talk:love", question: "지난번 질문", created_at: "2026-12-01T00:00:00Z" },
  ];
  fakes.state.messages = [
    { reading_id: "r-prev", role: "user", content: "고마워" },
    { reading_id: "r-prev", role: "assistant", content: "천천히 와도 괜찮아." },
  ];
  const res = await POST(post(base));
  assert.equal(res.status, 200);
  const visit = (fakes.state.inserted[0].saju_data as { talk: { visit: Record<string, unknown> } }).talk.visit;
  assert.equal(visit.kind, "same");
  assert.equal(visit.prevReadingId, "r-prev");
  assert.equal(visit.subjectIsSelf, true);
  // 지난 고민 글·마무리는 saju_data 에 복사하지 않는다 — 동의 철회 삭제가 saju_data 를 안 봐서 남는다. 채팅 때 참조로 읽는다
  assert.equal("prevQuestion" in visit, false);
  assert.equal("prevClosing" in visit, false);
  const stored = JSON.stringify(fakes.state.inserted[0].saju_data);
  assert.ok(!stored.includes("지난번 질문") && !stored.includes("천천히 와도 괜찮아"));
  assert.ok(!fakes.state.calls.includes("select:messages"));
});

test("visit_skips_conversations_deleted_by_consent_purge", async () => {
  // 정리(12-05) 전 상담은 대화·고민 글이 지워졌다 — "지난번엔 ~" 을 말하지 않게 차례에서 뺀다
  const { fakes, POST } = await setup();
  fakes.state.clearedAt = "2026-12-05T00:00:00Z";
  fakes.state.prevReadings = [
    { id: "r-gone", emotion_tag: "saju_talk:love", question: null, created_at: "2026-12-01T00:00:00Z" },
  ];
  let res = await POST(post(base));
  assert.equal(res.status, 200);
  let visit = (fakes.state.inserted[0].saju_data as { talk: { visit: Record<string, unknown> } }).talk.visit;
  assert.equal(visit.kind, "first");
  assert.equal(visit.prevReadingId, undefined);

  // 정리 뒤에 만든 상담은 그대로 센다
  const again = await setup();
  again.fakes.state.clearedAt = "2026-12-05T00:00:00Z";
  again.fakes.state.prevReadings = [
    { id: "r-new", emotion_tag: "saju_talk:love", question: "정리 뒤 질문", created_at: "2026-12-06T00:00:00Z" },
    { id: "r-gone", emotion_tag: "saju_talk:love", question: null, created_at: "2026-12-01T00:00:00Z" },
  ];
  res = await again.POST(post(base));
  visit = (again.fakes.state.inserted[0].saju_data as { talk: { visit: Record<string, unknown> } }).talk.visit;
  assert.equal(visit.kind, "same");
  assert.equal(visit.prevReadingId, "r-new");
});

const noInsertNoSpend = (calls: string[]) => {
  assert.ok(!calls.includes("insert:readings"), calls.join(","));
  assert.ok(!calls.includes("spendStars"), calls.join(","));
};

test("foreign_partner_404_no_spend", async () => {
  // 남의 프로필 id 를 상대로 넣어도 내 프로필로 걸러져 404 — 별을 빼기 전에
  const { fakes, POST } = await setup();
  fakes.state.profiles = [profile("me"), profile("p2", { user_id: "u2" })];
  const res = await POST(post({ ...base, concern: "partner", partnerProfileId: "p2" }));
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error, "profile_not_found");
  noInsertNoSpend(fakes.state.calls);
});

test("foreign_self_404_no_spend", async () => {
  const { fakes, POST } = await setup();
  fakes.state.profiles = [profile("me", { user_id: "u2" })];
  const res = await POST(post(base));
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error, "profile_not_found");
  noInsertNoSpend(fakes.state.calls);

  // 없는 프로필도 같다
  const none = await setup();
  none.fakes.state.profiles = [];
  const r2 = await none.POST(post(base));
  assert.equal(r2.status, 404);
  noInsertNoSpend(none.fakes.state.calls);
});

test("work_deep_stores_daeun", async () => {
  const { fakes, POST } = await setup();
  await POST(post({ ...base, concern: "work", depth: "deep" }));
  const d = fakes.state.inserted[0].saju_data as { daeun?: unknown[]; talk: { concern: string; depth: string; birthYear: number } };
  assert.equal(d.daeun?.length, 9);
  assert.deepEqual([d.talk.concern, d.talk.depth, d.talk.birthYear], ["work", "deep", 1992]);

  for (const patch of [{ concern: "work", depth: "timing" }, { concern: "love", depth: "deep" }]) {
    const other = await setup();
    await other.POST(post({ ...base, ...patch }));
    assert.equal("daeun" in (other.fakes.state.inserted[0].saju_data as object), false);
  }
});

test("duplicate_check_carries_partner", async () => {
  const a = await setup();
  await a.POST(post({ ...base, concern: "partner", partnerProfileId: "p2" }));
  assert.equal(a.fakes.state.dupSigs[0].partnerProfileId, "p2");
  const b = await setup();
  await b.POST(post({ ...base, concern: "partner", partnerProfileId: null }));
  assert.equal(b.fakes.state.dupSigs[0].partnerProfileId, null);
  const c = await setup();
  await c.POST(post(base));
  assert.equal(c.fakes.state.dupSigs[0].partnerProfileId, null);
});
