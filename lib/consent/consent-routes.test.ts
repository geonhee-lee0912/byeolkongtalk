// 동의 상태 응답(/api/auth/me)·저장(/api/consent)·거부(/api/consent/refuse)·대화 삭제 — 의존성은 resolve 훅으로
// ./consent-routes.fakes.ts(메모리 DB·세션·로거)로 바꿔 끼운다. 동의 계산·광고 동의 저장소 코드는 진짜가 돈다.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { NextRequest } from "next/server";
import type * as Fakes from "./consent-routes.fakes.ts";
import { CONSENT_EFFECTIVE_AT } from "./versions.ts";

// 시행 뒤 가입 — 시행 시각 하루 뒤(시행일을 바꿔도 테스트가 따라온다)
const AFTER_EFFECTIVE = new Date(CONSENT_EFFECTIVE_AT.getTime() + 86_400_000).toISOString();

globalThis.fetch = (async (input: unknown) => {
  throw new Error(`consent-routes.test: 네트워크 호출 금지 — ${String(input)}`);
}) as typeof fetch;

const BASE = "http://localhost:3000";
process.env.NEXT_PUBLIC_BASE_URL = BASE;

type ResolveResult = { url: string; format?: string | null; shortCircuit?: boolean };
type RegisterHooks = (hooks: {
  resolve: (s: string, c: unknown, next: (s: string, c?: unknown) => ResolveResult) => ResolveResult;
}) => unknown;
const registerHooks = (nodeModule as unknown as { registerHooks?: RegisterHooks }).registerHooks;

const FAKES_URL = new URL("./consent-routes.fakes.ts", import.meta.url).href;
const FAKED = ["/lib/supabase.ts", "/lib/session.ts", "/lib/logger.ts", "/lib/stars.ts"];

type Handler = (request: NextRequest) => Promise<Response>;
type Loaded = {
  fakes: typeof Fakes;
  me: () => Promise<Response>;
  consent: Handler;
  refuse: Handler;
  readingsList: () => Promise<Response>;
  readingOne: (id: string) => Promise<Response>;
  deleteConversations: typeof import("./conversations.ts").deleteConversations;
  purgeIfRefusedAfterSave: typeof import("./conversations.ts").purgeIfRefusedAfterSave;
};
let loaded: Promise<Loaded> | null = null;
function load(): Promise<Loaded> {
  loaded ??= (async () => {
    registerHooks!({
      resolve(specifier, context, next) {
        const r = next(specifier, context);
        return FAKED.some((s) => r.url.endsWith(s)) ? { ...r, url: FAKES_URL } : r;
      },
    });
    const fakes = (await import(FAKES_URL)) as typeof Fakes;
    const me = (await import("@/app/api/auth/me/route")).GET;
    const consent = (await import("@/app/api/consent/route")).POST;
    const refuse = (await import("@/app/api/consent/refuse/route")).POST;
    const readingsList = (await import("@/app/api/readings/route")).GET;
    const one = (await import("@/app/api/readings/[id]/route")).GET;
    const readingOne = (id: string) => one(new Request(`${BASE}/api/readings/${id}`), { params: Promise.resolve({ id }) });
    const { deleteConversations, purgeIfRefusedAfterSave } = await import("./conversations.ts");
    return { fakes, me, consent, refuse, readingsList, readingOne, deleteConversations, purgeIfRefusedAfterSave };
  })();
  return loaded;
}

const APP_UA = "Mozilla/5.0 ByeolkongApp/1.0.1 (ios)";
function post(path: string, body?: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(`${BASE}${path}`, {
    method: "POST",
    headers: { origin: BASE, "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const ALL = ["age14", "terms", "sensitive"];

beforeEach(async () => {
  (await load()).fakes.reset();
});

function seedUser(f: typeof Fakes, createdAt: string) {
  f.rows("users").push({ id: f.USER_ID, nickname: "콩", profile_img: null, created_at: createdAt });
}
function seedConversations(f: typeof Fakes) {
  f.rows("readings").push(
    { id: "r1", user_id: f.USER_ID, question: "연애 고민", next_reco: { question: "그 사람 마음", hook: "훅" } },
    { id: "r2", user_id: f.USER_ID, question: "직장 고민", next_reco: null },
    { id: "r3", user_id: "someone-else", question: "남의 고민", next_reco: { question: "남의 추천", hook: "남의 훅" } },
  );
  f.rows("messages").push(
    { id: 1, reading_id: "r1" },
    { id: 2, reading_id: "r1" },
    { id: 3, reading_id: "r2" },
    { id: 4, reading_id: "r3" },
  );
}

test("me: 기록 없는 기존 회원 → consentRequired 3개, isNewMember false", async () => {
  const { me, fakes } = await load();
  seedUser(fakes, "2026-06-01T00:00:00Z");
  const body = await (await me()).json();
  assert.deepEqual(body.consentRequired, ALL);
  assert.deepEqual(body.consentContext, { isNewMember: false, hasPayments: false, adConsented: false, termsChanged: true });
  assert.equal(body.isAuthenticated, true);
});

test("me: 시행 뒤 가입 + 완료 결제 + 광고 동의 중 → 맥락 true, 결제 대기만 있으면 false", async () => {
  const { me, fakes } = await load();
  seedUser(fakes, AFTER_EFFECTIVE);
  fakes.rows("payments").push({ id: 1, user_id: fakes.USER_ID, status: "pending" });
  fakes.rows("ad_consents").push({ user_id: fakes.USER_ID, status: "granted", first_granted_at: "x", granted_at: "x" });
  let body = await (await me()).json();
  assert.deepEqual(body.consentContext, { isNewMember: true, hasPayments: false, adConsented: true, termsChanged: true });
  fakes.rows("payments").push({ id: 2, user_id: fakes.USER_ID, status: "completed" });
  body = await (await me()).json();
  assert.equal(body.consentContext.hasPayments, true);
});

test("me: 시행 뒤 가입이어도 옛 버전에 동의한 적 있으면 신규 회원이 아니다(버전을 올린 뒤 '가입 취소'가 주 버튼이 되지 않게)", async () => {
  const { me, fakes } = await load();
  seedUser(fakes, AFTER_EFFECTIVE);
  for (const item of ALL) {
    fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item, version: "old", action: "granted", created_at: "2026-12-12T00:01:00Z" });
  }
  const body = await (await me()).json();
  assert.deepEqual(body.consentRequired, ALL);
  assert.equal(body.consentContext.isNewMember, false);
});

test("me: 시행 뒤 가입 + 동의를 마친 뒤 민감정보만 끈 회원은 신규 회원이 아니다('가입 취소'가 주 버튼이 되지 않게)", async () => {
  const { me, fakes } = await load();
  seedUser(fakes, AFTER_EFFECTIVE);
  for (const item of ALL) {
    fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item, version: "x", action: "granted", created_at: "2026-12-12T00:01:00Z" });
  }
  fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item: "sensitive", version: "x", action: "refused", created_at: "2026-12-13T00:00:00Z" });
  assert.equal((await (await me()).json()).consentContext.isNewMember, false);
});

test("me: 지금 판 약관에 동의하고 민감정보만 끈 회원 → termsChanged false('약관이 바뀌었어' 숨김), 옛 판 약관이면 true", async () => {
  const { me, fakes } = await load();
  const { CONSENT_VERSIONS } = await import("./versions.ts");
  seedUser(fakes, "2026-06-01T00:00:00Z");
  for (const item of ALL) {
    fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item, version: CONSENT_VERSIONS[item as keyof typeof CONSENT_VERSIONS], action: "granted", created_at: "2026-12-12T00:01:00Z" });
  }
  fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item: "sensitive", version: CONSENT_VERSIONS.sensitive, action: "refused", created_at: "2026-12-13T00:00:00Z" });
  let body = await (await me()).json();
  assert.deepEqual(body.consentRequired, ["sensitive"]);
  assert.equal(body.consentContext.termsChanged, false);
  fakes.rows("user_consents").length = 0;
  fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item: "terms", version: "old", action: "granted", created_at: "2026-12-12T00:01:00Z" });
  body = await (await me()).json();
  assert.equal(body.consentContext.termsChanged, true);
});

test("me: 시행 뒤 가입 + 거부 기록만 있으면 여전히 신규 회원", async () => {
  const { me, fakes } = await load();
  seedUser(fakes, AFTER_EFFECTIVE);
  fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item: "sensitive", version: "x", action: "refused", created_at: "2026-12-12T00:01:00Z" });
  assert.equal((await (await me()).json()).consentContext.isNewMember, true);
});

test("hasPaymentHistory: refunded 만 → true, pending 만 → false, completed → true, DB 오류는 던짐", async () => {
  const { fakes } = await load();
  const { hasPaymentHistory } = await import("./payments.ts");
  const db = fakes.getServiceSupabase() as never;
  fakes.rows("payments").push({ id: 1, user_id: fakes.USER_ID, status: "pending" });
  assert.equal(await hasPaymentHistory(db, fakes.USER_ID), false);
  fakes.rows("payments").push({ id: 2, user_id: fakes.USER_ID, status: "refunded" });
  assert.equal(await hasPaymentHistory(db, fakes.USER_ID), true);
  fakes.reset();
  fakes.rows("payments").push({ id: 3, user_id: fakes.USER_ID, status: "completed" });
  assert.equal(await hasPaymentHistory(db, fakes.USER_ID), true);
  fakes.state.tableErrors.payments = { message: "boom" };
  await assert.rejects(hasPaymentHistory(db, fakes.USER_ID));
});

test("me: 필수 3개 모두 동의 기록 있으면 consentRequired 빈 배열", async () => {
  const { me, fakes } = await load();
  seedUser(fakes, "2026-06-01T00:00:00Z");
  const { CONSENT_VERSIONS } = await import("./versions.ts");
  for (const item of ALL) {
    fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item, version: CONSENT_VERSIONS[item as "age14"], action: "granted", created_at: "2026-12-11T05:00:00Z" });
  }
  assert.deepEqual((await (await me()).json()).consentRequired, []);
});

test("me: 동의 조회가 실패해도 로그인 응답은 그대로, consentRequired 는 [] 이고 로그가 남는다", async () => {
  const { me, fakes } = await load();
  seedUser(fakes, "2026-06-01T00:00:00Z");
  fakes.state.tableErrors.user_consents = { message: "boom" };
  const res = await me();
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.consentRequired, []);
  assert.equal(body.user.id, fakes.USER_ID);
  assert.equal(body.isAuthenticated, true);
  assert.ok(fakes.state.logs.some((l) => l.level === "error" && l.route === "/api/auth/me"));
});

test("POST /api/consent: terms 빠지면 400 required_missing, 아무것도 기록 안 함", async () => {
  const { consent, fakes } = await load();
  const res = await consent(post("/api/consent", { items: ["age14", "sensitive"], ad: true }));
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: "required_missing" });
  assert.equal(fakes.rows("user_consents").length, 0);
  assert.equal(fakes.state.rpcs.length, 0);
});

test("POST /api/consent: 모르는 항목은 400, 기록 없음", async () => {
  const { consent, fakes } = await load();
  const res = await consent(post("/api/consent", { items: [...ALL, "marketing"], ad: false }));
  assert.equal(res.status, 400);
  assert.equal(fakes.rows("user_consents").length, 0);
});

test("POST /api/consent: 3개 + ad true → user_consents 3행(앱 UA 는 ios) + setAdConsent(consent_screen)", async () => {
  const { consent, fakes } = await load();
  const res = await consent(post("/api/consent", { items: ALL, ad: true }, { "user-agent": APP_UA }));
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.ok, true);
  assert.equal(json.adNotice.kind, "grant");
  assert.match(json.adNotice.date, /\S/);
  const saved = fakes.rows("user_consents");
  assert.deepEqual(saved.map((r) => r.item).sort(), [...ALL].sort());
  assert.ok(saved.every((r) => r.action === "granted" && r.platform === "ios" && r.screen === "consent_gate" && r.user_id === fakes.USER_ID));
  assert.equal(fakes.state.rpcs.length, 1);
  assert.equal(fakes.state.rpcs[0].args.p_source, "consent_screen");
  assert.equal(fakes.state.rpcs[0].args.p_grant, true);
});

test("POST /api/consent: 웹(앱 UA 없음)은 platform web, ad false 면 광고 호출 없음", async () => {
  const { consent, fakes } = await load();
  await consent(post("/api/consent", { items: ALL, ad: false }, { "user-agent": "Mozilla/5.0 Chrome" }));
  assert.ok(fakes.rows("user_consents").every((r) => r.platform === "web"));
  assert.equal((await (await consent(post("/api/consent", { items: ALL, ad: false }))).json()).adNotice, null);
  assert.equal(fakes.state.rpcs.length, 0);
});

test("POST /api/consent: 이미 광고 동의 중이면 setAdConsent 호출 안 함", async () => {
  const { consent, fakes } = await load();
  fakes.rows("ad_consents").push({ user_id: fakes.USER_ID, status: "granted", first_granted_at: "x", granted_at: "x" });
  const res = await consent(post("/api/consent", { items: ALL, ad: true }));
  assert.equal(res.status, 200);
  assert.equal(fakes.state.rpcs.length, 0);
  assert.equal((await res.json()).adNotice, null);
});

test("POST /api/consent: 광고 저장이 실패해도 필수 동의 저장은 200", async () => {
  const { consent, fakes } = await load();
  fakes.state.rpcError = { message: "rpc down" };
  const res = await consent(post("/api/consent", { items: ALL, ad: true }));
  assert.equal(res.status, 200);
  assert.equal(fakes.rows("user_consents").length, 3);
  assert.equal((await res.json()).adNotice, null);
  assert.ok(fakes.state.logs.some((l) => l.level === "error"));
});

test("POST /api/consent: 다른 출처 요청은 403", async () => {
  const { consent, fakes } = await load();
  const res = await consent(post("/api/consent", { items: ALL, ad: false }, { origin: "https://evil.example" }));
  assert.equal(res.status, 403);
  assert.equal(fakes.rows("user_consents").length, 0);
});

test("POST /api/consent/refuse: 다른 출처 요청은 403, 기록·삭제 없음", async () => {
  const { refuse, fakes } = await load();
  seedConversations(fakes);
  const res = await refuse(post("/api/consent/refuse", {}, { origin: "https://evil.example" }));
  assert.equal(res.status, 403);
  assert.equal(fakes.rows("user_consents").length, 0);
  assert.equal(fakes.rows("messages").length, 4);
  assert.equal(fakes.rows("consent_cleanups").length, 0);
});

test("POST /api/consent/refuse: 본문 screen 이 mypage 면 기록 screen 도 mypage", async () => {
  const { refuse, fakes } = await load();
  assert.equal((await refuse(post("/api/consent/refuse", { screen: "mypage" }))).status, 200);
  assert.equal(fakes.rows("user_consents")[0].screen, "mypage");
});

test("POST /api/consent/refuse: 본문 없음·모르는 값·깨진 본문은 consent_gate", async () => {
  const { refuse, fakes } = await load();
  assert.equal((await refuse(post("/api/consent/refuse"))).status, 200);
  assert.equal((await refuse(post("/api/consent/refuse", { screen: "evil" }))).status, 200);
  const broken = new NextRequest(`${BASE}/api/consent/refuse`, {
    method: "POST",
    headers: { origin: BASE, "content-type": "application/json" },
    body: "{not json",
  });
  assert.equal((await refuse(broken)).status, 200);
  assert.deepEqual(fakes.rows("user_consents").map((r) => r.screen), ["consent_gate", "consent_gate", "consent_gate"]);
});

test("POST /api/consent/refuse: messages 삭제 + question null + sensitive refused 기록, 두 번째 호출도 다시 삭제", async () => {
  const { refuse, fakes } = await load();
  seedConversations(fakes);
  const res = await refuse(post("/api/consent/refuse", {}));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.deepEqual(fakes.rows("messages").map((m) => m.id), [4]);
  assert.deepEqual(fakes.rows("readings").map((r) => r.question), [null, null, "남의 고민"]);
  assert.deepEqual(fakes.rows("readings").map((r) => r.next_reco), [null, null, { question: "남의 추천", hook: "남의 훅" }]);
  assert.equal(fakes.rows("readings").length, 3);
  const c = fakes.rows("user_consents");
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].item, c[0].action], ["sensitive", "refused"]);
  assert.equal(fakes.rows("consent_cleanups")[0].kind, "refused");

  // 다시 동의했다 새 대화를 만들고 또 거부해도 지워진다
  fakes.rows("readings").push({ id: "r4", user_id: fakes.USER_ID, question: "새 고민" });
  fakes.rows("messages").push({ id: 5, reading_id: "r4" });
  await refuse(post("/api/consent/refuse", {}));
  assert.deepEqual(fakes.rows("messages").map((m) => m.id), [4]);
  assert.equal(fakes.rows("readings").find((r) => r.id === "r4")!.question, null);
  assert.equal(fakes.rows("user_consents").length, 2);
});

test("deleteConversations(bulk): 두 번째 호출은 {deleted:false}", async () => {
  const { deleteConversations, fakes } = await load();
  seedConversations(fakes);
  const db = fakes.getServiceSupabase() as never;
  assert.deepEqual(await deleteConversations(db, fakes.USER_ID, "bulk"), { deleted: true });
  assert.equal(fakes.rows("consent_cleanups")[0].kind, "bulk");
  fakes.rows("readings").push({ id: "r9", user_id: fakes.USER_ID, question: "나중 고민" });
  assert.deepEqual(await deleteConversations(db, fakes.USER_ID, "bulk"), { deleted: false });
  assert.equal(fakes.rows("readings").find((r) => r.id === "r9")!.question, "나중 고민");
});

test("deleteConversations: 상담만 지운다 — 산 운세 리포트는 남기고, 우리 사이·연습 대화는 지우고, 관계 요약·메모를 비운다", async () => {
  const { deleteConversations, fakes } = await load();
  fakes.rows("readings").push(
    { id: "t1", user_id: fakes.USER_ID, consultation_type: "tarot", emotion_tag: "걔 속마음이 궁금해", question: "연애 고민" },
    { id: "f1", user_id: fakes.USER_ID, consultation_type: "saju", emotion_tag: "fortune:saju_full", question: "평생 사주" },
    { id: "rel", user_id: fakes.USER_ID, consultation_type: "relationship", emotion_tag: null, question: null },
    { id: "sim", user_id: fakes.USER_ID, consultation_type: "relationship_sim", emotion_tag: null, question: "첫 연락" },
  );
  fakes.rows("messages").push(
    { id: 1, reading_id: "t1" },
    { id: 2, reading_id: "f1" },
    { id: 3, reading_id: "rel" },
    { id: 4, reading_id: "sim" },
  );
  fakes.rows("relationships").push(
    {
      id: "R1",
      user_id: fakes.USER_ID,
      rolling_summary: "지난 이야기",
      summarized_msg_count: 12,
      memo: {
        prescriptions: [{ text: "x", created_at: "t" }],
        pending_checkin: { text: "y", created_at: "t" },
        skill_log: [{ skill: "s", reading_id: "r", summary: "z", created_at: "t" }],
        skill_grace: { key: "card", remaining: 3 },
        active_skill: { key: "judge", started_at: "t", assistant_turns: 1 },
      },
    },
    { id: "R2", user_id: "someone-else", rolling_summary: "남의 이야기", summarized_msg_count: 3, memo: { a: 1 } },
  );
  await deleteConversations(fakes.getServiceSupabase() as never, fakes.USER_ID, "refused");
  assert.deepEqual(fakes.rows("messages").map((m) => m.id), [2]);
  assert.deepEqual(
    fakes.rows("readings").map((r) => [r.id, r.question]),
    [["t1", null], ["f1", "평생 사주"], ["rel", null], ["sim", null]],
  );
  const [mine, other] = fakes.rows("relationships");
  // 산 남은 턴(skill_grace)·진행 중 스킬 상태(글 없음)는 두고, 대화에서 나온 처방·체크인·스킬 요약만 비운다
  assert.deepEqual(
    [mine.rolling_summary, mine.summarized_msg_count, mine.memo],
    [null, 0, { skill_grace: { key: "card", remaining: 3 }, active_skill: { key: "judge", started_at: "t", assistant_turns: 1 } }],
  );
  assert.deepEqual([other.rolling_summary, other.summarized_msg_count, other.memo], ["남의 이야기", 3, { a: 1 }]);
});

for (const kind of ["refused", "bulk"] as const) {
  test(`deleteConversations(${kind}): 내 위기 기록(sensitive_alerts)도 지우고 남의 것은 둔다`, async () => {
    const { deleteConversations, fakes } = await load();
    fakes.rows("sensitive_alerts").push(
      { id: 1, user_id: fakes.USER_ID, reading_id: "t1", message_text: "발췌" },
      { id: 2, user_id: fakes.USER_ID, reading_id: null, message_text: "발췌2" },
      { id: 3, user_id: "someone-else", reading_id: "x", message_text: "남의 발췌" },
    );
    await deleteConversations(fakes.getServiceSupabase() as never, fakes.USER_ID, kind);
    assert.deepEqual(fakes.rows("sensitive_alerts").map((a) => a.id), [3]);
  });
}

test("deleteConversations(bulk): 이미 정리한 회원이면 위기 기록도 건드리지 않는다", async () => {
  const { deleteConversations, fakes } = await load();
  fakes.rows("consent_cleanups").push({ user_id: fakes.USER_ID, kind: "bulk", done_at: "2026-12-01T00:00:00.000Z" });
  fakes.rows("sensitive_alerts").push({ id: 1, user_id: fakes.USER_ID, reading_id: null, message_text: "발췌" });
  assert.deepEqual(await deleteConversations(fakes.getServiceSupabase() as never, fakes.USER_ID, "bulk"), { deleted: false });
  assert.equal(fakes.rows("sensitive_alerts").length, 1);
});

test("deleteConversations: sensitive_alerts 삭제 오류면 던지고 consent_cleanups 를 쓰지 않는다", async () => {
  const { deleteConversations, fakes } = await load();
  fakes.state.tableErrors["sensitive_alerts:delete"] = { message: "boom" };
  await assert.rejects(
    deleteConversations(fakes.getServiceSupabase() as never, fakes.USER_ID, "refused"),
    /sensitive_alerts 삭제 실패: boom/,
  );
  assert.equal(fakes.rows("consent_cleanups").length, 0);
});

test("deleteConversations: 위기 알림의 어드민 검토 메모 사본은 note 만 비우고 actionTaken 은 남긴다 — 남의 알림 사본은 그대로", async () => {
  const { deleteConversations, fakes } = await load();
  fakes.rows("sensitive_alerts").push(
    { id: 1, user_id: fakes.USER_ID, reading_id: null, message_text: "발췌" },
    { id: 2, user_id: "someone-else", reading_id: null, message_text: "남의 발췌" },
  );
  fakes.rows("admin_actions").push(
    { id: "a1", action: "sensitive_review", target_id: "1", payload: { actionTaken: "contacted", note: "개인 메모" } },
    { id: "a2", action: "sensitive_review", target_id: "1", payload: { actionTaken: "none" } },
    { id: "a3", action: "sensitive_review", target_id: "2", payload: { actionTaken: "contacted", note: "남의 메모" } },
    { id: "a4", action: "other_action", target_id: "1", payload: { note: "다른 액션" } },
  );
  await deleteConversations(fakes.getServiceSupabase() as never, fakes.USER_ID, "refused");
  const byId = Object.fromEntries(fakes.rows("admin_actions").map((r) => [r.id as string, r.payload]));
  assert.deepEqual(byId.a1, { actionTaken: "contacted" });
  assert.deepEqual(byId.a2, { actionTaken: "none" });
  assert.deepEqual(byId.a3, { actionTaken: "contacted", note: "남의 메모" });
  assert.deepEqual(byId.a4, { note: "다른 액션" });
  assert.deepEqual(fakes.rows("sensitive_alerts").map((a) => a.id), [2]);
});

test("deleteConversations: 위기 알림이 없으면 admin_actions 를 건드리지 않는다", async () => {
  const { deleteConversations, fakes } = await load();
  await deleteConversations(fakes.getServiceSupabase() as never, fakes.USER_ID, "refused");
  assert.ok(!fakes.state.ops.some((o) => o.endsWith(":admin_actions")));
});

test("deleteConversations: admin_actions 조회 오류면 던지고 알림을 지우지 않는다", async () => {
  const { deleteConversations, fakes } = await load();
  fakes.rows("sensitive_alerts").push({ id: 1, user_id: fakes.USER_ID, reading_id: null, message_text: "발췌" });
  fakes.state.tableErrors["admin_actions:select"] = { message: "boom" };
  await assert.rejects(
    deleteConversations(fakes.getServiceSupabase() as never, fakes.USER_ID, "refused"),
    /admin_actions 조회 실패: boom/,
  );
  assert.equal(fakes.rows("sensitive_alerts").length, 1);
  assert.equal(fakes.rows("consent_cleanups").length, 0);
});

test("deleteConversations: 대화가 많아도(1500건) 전부 지운다", async () => {
  const { deleteConversations, fakes } = await load();
  for (let i = 0; i < 1500; i++) {
    fakes.rows("readings").push({ id: `m${i}`, user_id: fakes.USER_ID, question: "q" });
    fakes.rows("messages").push({ id: i, reading_id: `m${i}` });
  }
  await deleteConversations(fakes.getServiceSupabase() as never, fakes.USER_ID, "refused");
  assert.equal(fakes.rows("messages").length, 0);
});

// 지운 대화 — 동의 정리 기록(consent_cleanups.done_at) 전에 만든 상담 readings. 산 운세 리포트는 지우지 않으니 그대로 보인다.
function seedForList(f: typeof Fakes) {
  const before = "2026-12-01T00:00:00.000Z";
  f.rows("readings").push(
    { id: "t1", user_id: f.USER_ID, consultation_type: "tarot", emotion_tag: "걔 속마음이 궁금해", question: "연애 고민", created_at: before, profile_id: null },
    { id: "f1", user_id: f.USER_ID, consultation_type: "saju", emotion_tag: "fortune:saju_full", question: "평생 사주", created_at: before, profile_id: null },
  );
  f.rows("messages").push(
    { id: 1, reading_id: "t1", role: "assistant", content: "풀이[END]", created_at: before },
    { id: 2, reading_id: "f1", role: "assistant", content: "{}", created_at: before },
  );
}

test("지운 상담은 목록에서 빠진다 — 운세 리포트·정리 뒤 새 상담은 남는다", async () => {
  const { readingsList, deleteConversations, fakes } = await load();
  seedForList(fakes);
  assert.deepEqual((await (await readingsList()).json()).readings.map((r: { id: string }) => r.id), ["t1", "f1"]);
  await deleteConversations(fakes.getServiceSupabase() as never, fakes.USER_ID, "refused");
  const later = new Date(Date.now() + 60_000).toISOString();
  fakes.rows("readings").push({ id: "t2", user_id: fakes.USER_ID, consultation_type: "tarot", emotion_tag: "걔 속마음이 궁금해", question: "새 고민", created_at: later, profile_id: null });
  const ids = (await (await readingsList()).json()).readings.map((r: { id: string }) => r.id);
  assert.deepEqual(ids.sort(), ["f1", "t2"]);
});

test("GET /api/readings/[id]: 지운 상담은 410 conversation_deleted, 운세 리포트는 200", async () => {
  const { readingOne, deleteConversations, fakes } = await load();
  seedForList(fakes);
  assert.equal((await readingOne("t1")).status, 200);
  await deleteConversations(fakes.getServiceSupabase() as never, fakes.USER_ID, "refused");
  const gone = await readingOne("t1");
  assert.equal(gone.status, 410);
  assert.deepEqual(await gone.json(), { error: "conversation_deleted" });
  assert.equal((await readingOne("f1")).status, 200);
});

test("비로그인 → 두 POST 모두 401, 기록·삭제 없음", async () => {
  const { consent, refuse, fakes } = await load();
  seedConversations(fakes);
  fakes.state.sessionUserId = null;
  assert.equal((await consent(post("/api/consent", { items: ALL, ad: true }))).status, 401);
  assert.equal((await refuse(post("/api/consent/refuse", {}))).status, 401);
  assert.equal(fakes.rows("user_consents").length, 0);
  assert.equal(fakes.rows("messages").length, 4);
});

// ── 철회 경합·삭제 실패 ─────────────────────────────────
test("POST /api/consent/refuse: 거부 기록 저장이 실패하면 500, 대화는 그대로", async () => {
  const { refuse, fakes } = await load();
  seedConversations(fakes);
  fakes.state.tableErrors["user_consents:insert"] = { message: "boom" };
  const res = await refuse(post("/api/consent/refuse", {}));
  assert.equal(res.status, 500);
  assert.equal(fakes.rows("messages").length > 1, true);
});

test("POST /api/consent/refuse: 거부는 기록됐는데 대화 삭제만 실패하면 200 + deletePending, 오류를 남긴다", async () => {
  const { refuse, fakes } = await load();
  seedConversations(fakes);
  fakes.state.tableErrors["messages:delete"] = { message: "boom" };
  const res = await refuse(post("/api/consent/refuse", {}));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, deletePending: true });
  assert.equal(fakes.rows("user_consents").at(-1)?.action, "refused");
  assert.equal(fakes.rows("consent_cleanups").length, 0); // 크론이 다시 지울 표식(거부 뒤 정리 기록 없음)
  assert.ok(fakes.state.logs.some((l) => l.level === "error" && l.route === "/api/consent/refuse"));
});

test("purgeIfRefusedAfterSave: 동의 상태면 아무것도 지우지 않는다", async () => {
  const { purgeIfRefusedAfterSave, fakes } = await load();
  seedConversations(fakes);
  for (const item of ALL) {
    fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item, version: "x", action: "granted", created_at: "2026-12-12T00:00:00Z" });
  }
  const before = fakes.rows("messages").length;
  assert.equal(await purgeIfRefusedAfterSave(fakes.getServiceSupabase() as never, fakes.USER_ID), false);
  assert.equal(fakes.rows("messages").length, before);
});

test("purgeIfRefusedAfterSave: 턴 도중 민감정보를 껐으면(가장 최근 기록이 거부) 방금 저장한 대화·위기 기록까지 지운다", async () => {
  const { purgeIfRefusedAfterSave, fakes } = await load();
  seedConversations(fakes);
  fakes.rows("sensitive_alerts").push({ id: 7, user_id: fakes.USER_ID, reading_id: "r1", message_text: "발췌" });
  fakes.rows("user_consents").push(
    { user_id: fakes.USER_ID, item: "sensitive", version: "x", action: "granted", created_at: "2026-12-12T00:00:00Z" },
    { user_id: fakes.USER_ID, item: "sensitive", version: "x", action: "refused", created_at: "2026-12-13T00:00:00Z" },
  );
  assert.equal(await purgeIfRefusedAfterSave(fakes.getServiceSupabase() as never, fakes.USER_ID), true);
  assert.deepEqual(fakes.rows("messages").map((m) => m.id), [4]);
  assert.equal(fakes.rows("sensitive_alerts").length, 0);
});

test("purgeIfRefusedAfterSave: 껐다가 다시 동의했으면, 또 버전만 올라 다시 동의가 필요한 회원이면 지우지 않는다", async () => {
  const { purgeIfRefusedAfterSave, fakes } = await load();
  seedConversations(fakes);
  const before = fakes.rows("messages").length;
  fakes.rows("user_consents").push(
    { user_id: fakes.USER_ID, item: "sensitive", version: "old", action: "refused", created_at: "2026-12-12T00:00:00Z" },
    { user_id: fakes.USER_ID, item: "sensitive", version: "old", action: "granted", created_at: "2026-12-13T00:00:00Z" },
  );
  assert.equal(await purgeIfRefusedAfterSave(fakes.getServiceSupabase() as never, fakes.USER_ID), false);
  assert.equal(fakes.rows("messages").length, before);
});

test("purgeIfRefusedAfterSave: 다시 지우기가 실패하면 던지고, 정리 기록(지운 상담 표시 기준)은 그대로 둔다", async () => {
  const { purgeIfRefusedAfterSave, fakes } = await load();
  seedConversations(fakes);
  fakes.rows("consent_cleanups").push({ user_id: fakes.USER_ID, kind: "refused", done_at: "2026-12-13T00:00:01Z" });
  fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item: "sensitive", version: "x", action: "refused", created_at: "2026-12-13T00:00:00Z" });
  fakes.state.tableErrors["messages:delete"] = { message: "boom" };
  await assert.rejects(purgeIfRefusedAfterSave(fakes.getServiceSupabase() as never, fakes.USER_ID), /messages 삭제 실패: boom/);
  assert.equal(fakes.rows("consent_cleanups")[0]?.done_at, "2026-12-13T00:00:01Z");
});

test("purgeIfRefusedAfterSave: 동의 재조회가 실패하면 던지고, 정리 기록은 그대로 둔다", async () => {
  const { purgeIfRefusedAfterSave, fakes } = await load();
  fakes.rows("consent_cleanups").push({ user_id: fakes.USER_ID, kind: "refused", done_at: "2026-12-13T00:00:01Z" });
  fakes.state.tableErrors["user_consents:select"] = { message: "boom" };
  await assert.rejects(purgeIfRefusedAfterSave(fakes.getServiceSupabase() as never, fakes.USER_ID), /user_consents 조회 실패: boom/);
  assert.equal(fakes.rows("consent_cleanups")[0]?.done_at, "2026-12-13T00:00:01Z");
});

test("POST /api/consent: 끈 뒤 삭제가 안 끝난 회원이 다시 동의하면 먼저 마저 지우고 동의를 저장한다", async () => {
  const { consent, fakes } = await load();
  seedConversations(fakes);
  fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item: "sensitive", version: "x", action: "refused", created_at: "2026-12-11T00:00:00Z" });
  const res = await consent(post("/api/consent", { items: ALL, ad: false }));
  assert.equal(res.status, 200);
  assert.deepEqual(fakes.rows("messages").map((m) => m.id), [4]);
  assert.equal(fakes.rows("consent_cleanups").length, 1);
  assert.equal(fakes.rows("user_consents").at(-1)?.action, "granted");
});

test("POST /api/consent: 그 삭제가 실패하면 동의를 저장하지 않고 500", async () => {
  const { consent, fakes } = await load();
  seedConversations(fakes);
  fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item: "sensitive", version: "x", action: "refused", created_at: "2026-12-11T00:00:00Z" });
  fakes.state.tableErrors["messages:delete"] = { message: "boom" };
  const res = await consent(post("/api/consent", { items: ALL, ad: false }));
  assert.equal(res.status, 500);
  assert.equal(fakes.rows("user_consents").length, 1);
});

test("POST /api/consent: 철회 삭제를 이미 마친 회원이 다시 동의하면 지우지 않는다", async () => {
  const { consent, fakes } = await load();
  fakes.rows("readings").push({ id: "f1", user_id: fakes.USER_ID, emotion_tag: "fortune:saju_full", question: "평생 사주" });
  fakes.rows("messages").push({ id: 9, reading_id: "f1", role: "assistant", content: "리포트" });
  fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item: "sensitive", version: "x", action: "refused", created_at: "2026-12-11T00:00:00Z" });
  fakes.rows("consent_cleanups").push({ user_id: fakes.USER_ID, kind: "refused", done_at: "2026-12-11T00:00:01Z" });
  const res = await consent(post("/api/consent", { items: ALL, ad: false }));
  assert.equal(res.status, 200);
  assert.equal(fakes.rows("messages").length, 1);
  assert.equal(fakes.rows("consent_cleanups")[0].done_at, "2026-12-11T00:00:01Z");
});

test("POST /api/consent: 삭제 뒤 대화 없이 고민 글만 남은 상담(동의 확인 직후 철회가 낀 시작)이 있으면 먼저 비우고 동의를 저장한다", async () => {
  const { consent, fakes } = await load();
  fakes.rows("readings").push({ id: "t1", user_id: fakes.USER_ID, emotion_tag: null, question: "고민 글" });
  fakes.rows("user_consents").push({ user_id: fakes.USER_ID, item: "sensitive", version: "x", action: "refused", created_at: "2026-12-11T00:00:00Z" });
  fakes.rows("consent_cleanups").push({ user_id: fakes.USER_ID, kind: "refused", done_at: "2026-12-11T00:00:01Z" });
  const res = await consent(post("/api/consent", { items: ALL, ad: false }));
  assert.equal(res.status, 200);
  assert.equal(fakes.rows("readings")[0].question, null);
  assert.notEqual(fakes.rows("consent_cleanups")[0].done_at, "2026-12-11T00:00:01Z");
});


// ── 친구 초대 별 지급 ──
function seedPendingReferral(f: typeof Fakes) {
  f.rows("referrals").push({ invitee_user_id: f.USER_ID, inviter_user_id: "inviter-1", code: "k7m2p9qa", granted_at: null });
}
const CONSENT_BODY = { items: ["age14", "terms", "sensitive"], ad: false };

test("대기 초대가 있으면 동의 저장 뒤 양쪽에 별", async () => {
  const { fakes, consent } = await load();
  seedPendingReferral(fakes);
  const res = await consent(post("/api/consent", CONSENT_BODY));
  assert.equal(res.status, 200);
  assert.deepEqual(
    fakes.state.charges.map((c) => c.paymentId).sort(),
    [`referral_invitee:${fakes.USER_ID}`, `referral_inviter:${fakes.USER_ID}`],
  );
  assert.ok(fakes.rows("referrals")[0].granted_at);
});

test("지급이 실패해도 동의 저장은 200, error_logs 에 남고 granted 아님", async () => {
  const { fakes, consent } = await load();
  seedPendingReferral(fakes);
  fakes.state.chargeFail = true;
  const res = await consent(post("/api/consent", CONSENT_BODY));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, adNotice: null });
  assert.equal(fakes.rows("referrals")[0].granted_at, null);
  assert.ok(fakes.state.logs.some((l) => l.level === "error" && l.route === "/api/consent" && l.step === "referral_grant"));
  // error_logs 는 탈퇴 뒤에도 남는다 — 메시지에 회원 번호가 없어야 한다
  assert.ok(fakes.state.logs.every((l) => !l.message.includes(fakes.USER_ID)));
});

test("동시에 두 번 동의해도 별은 각자 한 번", async () => {
  const { fakes, consent } = await load();
  seedPendingReferral(fakes);
  const [a, b] = await Promise.all([consent(post("/api/consent", CONSENT_BODY)), consent(post("/api/consent", CONSENT_BODY))]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.deepEqual(
    fakes.state.charges.map((c) => c.paymentId).sort(),
    [`referral_invitee:${fakes.USER_ID}`, `referral_inviter:${fakes.USER_ID}`],
  );
});

test("필수 동의 저장이 실패하면 지급하지 않는다", async () => {
  const { fakes, consent } = await load();
  seedPendingReferral(fakes);
  fakes.state.tableErrors.user_consents = { message: "boom" };
  const res = await consent(post("/api/consent", CONSENT_BODY));
  assert.equal(res.status, 500);
  assert.equal(fakes.state.charges.length, 0);
  assert.equal(fakes.rows("referrals")[0].granted_at, null);
});
