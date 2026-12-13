// 계약: 새 사주 상담을 만드는 길은 닫혔다(운영자 11-22 A). 지난 상담 보기·끝나지 않은 상담 마저 하기는 그대로.
// 별이 나가는 경로라 실제 라우트를 돌린다 — DB·세션·별·로거만 ./closed.fakes.ts 로 바꿔 끼운다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { NextRequest } from "next/server";
import type * as Fakes from "./closed.fakes.ts";

// registerHooks 는 Node 22.15·23.5+ 에 있는데 설치된 @types/node(20) 엔 아직 타입이 없다 — 쓰는 모양만 선언한다.
type ResolveResult = { url: string; format?: string | null; shortCircuit?: boolean };
type RegisterHooks = (hooks: {
  resolve: (
    specifier: string,
    context: unknown,
    nextResolve: (specifier: string, context?: unknown) => ResolveResult,
  ) => ResolveResult;
}) => unknown;
const registerHooks = (nodeModule as unknown as { registerHooks?: RegisterHooks }).registerHooks;

const FAKES_URL = new URL("./closed.fakes.ts", import.meta.url).href;
// 동의 게이트는 이 테스트의 관심사가 아니다 — 통과 스텁으로 바꾼다(게이트는 lib/consent/require.test.ts 가 본다)
const CONSENT_STUB_URL = new URL("../consent/require.passthrough.ts", import.meta.url).href;
const FAKED = ["/lib/session.ts", "/lib/supabase.ts", "/lib/stars.ts", "/lib/logger.ts"];

let loaded: Promise<typeof Fakes> | null = null;
function loadFakes(): Promise<typeof Fakes> {
  loaded ??= (async () => {
    registerHooks!({
      resolve(specifier, context, nextResolve) {
        const r = nextResolve(specifier, context);
        if (r.url.endsWith("/lib/consent/require.ts")) return { ...r, url: CONSENT_STUB_URL };
        return FAKED.some((suffix) => r.url.endsWith(suffix)) ? { ...r, url: FAKES_URL } : r;
      },
    });
    return (await import(FAKES_URL)) as typeof Fakes;
  })();
  return loaded;
}

const post = (path: string, body: unknown) =>
  new NextRequest(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const CLOSED = { error: "사주 상담은 종료됐어", code: "SERVICE_CLOSED" };

test("새 사주 상담 — 410, 세션·DB·별보다 먼저", async () => {
  const fakes = await loadFakes();
  fakes.reset();
  const { POST } = await import("@/app/api/readings/route");
  const res = await POST(post("/api/readings", { question: "고민", sajuData: {} }));
  assert.equal(res.status, 410);
  assert.deepEqual(await res.json(), CLOSED);
  assert.deepEqual(fakes.state.calls, []);
});

const parent = (consultation_type: string) => ({
  id: "p1",
  user_id: "u1",
  consultation_type,
  has_sensitive: false,
  spread_type: "one_card",
  saju_data: {},
});

test("사주 이어가기 — 410, 대화·잔액·리딩·차감을 건드리지 않는다", async () => {
  const fakes = await loadFakes();
  const { POST } = await import("@/app/api/readings/continue/route");
  for (const mode of ["fresh", "deep"]) {
    fakes.reset(parent("saju"));
    const res = await POST(post("/api/readings/continue", { previousReadingId: "p1", mode, concern: "이어서" }));
    assert.equal(res.status, 410, mode);
    assert.deepEqual(await res.json(), CLOSED, mode);
    assert.deepEqual(fakes.state.calls, ["getSession", "select:readings"], mode);
  }
});

test("사주 이어가기 — 남의 리딩이면 종료 안내보다 소유권 거절이 먼저", async () => {
  const fakes = await loadFakes();
  const { POST } = await import("@/app/api/readings/continue/route");
  fakes.reset({ ...parent("saju"), user_id: "someone-else" });
  const res = await POST(post("/api/readings/continue", { previousReadingId: "p1", mode: "deep", concern: "이어서" }));
  assert.equal(res.status, 403);
});

test("타로 이어가기는 그대로 지나간다", async () => {
  const fakes = await loadFakes();
  const { POST } = await import("@/app/api/readings/continue/route");
  fakes.reset(parent("tarot"));
  const res = await POST(post("/api/readings/continue", { previousReadingId: "p1", mode: "deep", concern: "이어서" }));
  assert.equal(res.status, 400);
  assert.equal(((await res.json()) as { error: string }).error, "parent_not_ended");
});

test("/saju 는 첫 탭으로 보내고, /saju/concern → /saju/pick 이 사주톡 입구다", () => {
  const entry = readFileSync("app/(consultations)/saju/page.tsx", "utf8");
  assert.ok(!entry.includes('"use client"'));
  assert.match(entry, /redirect\("\/"\)/);
  // 고민 적기(①) → 풀이 고르기(②)에서 시작한다(사주톡 타로 흐름 12-13)
  const concern = readFileSync("app/(consultations)/saju/concern/page.tsx", "utf8");
  assert.ok(concern.includes('"/saju/pick"'));
  const pick = readFileSync("app/(consultations)/saju/pick/page.tsx", "utf8");
  assert.ok(pick.includes("/api/consultations/saju/start"));
  for (const s of [concern, pick]) {
    assert.ok(!s.includes('redirect("/fortune")'));
    // 입구가 옛 사주 상담 생성 라우트를 부르면 안 된다
    assert.ok(!/["`']\/api\/readings["`']/.test(s));
  }
});

test("지난 사주 결과에 옛 사주 상담을 새로 만드는 버튼이 없다", () => {
  const s = readFileSync("app/(consultations)/saju/result/page.tsx", "utf8");
  for (const gone of ["RechargeBlock", "ContinuationModal", 'href="/saju"', "새 사주"]) {
    assert.ok(!s.includes(gone), gone);
  }
  // '이어서 대화하기'는 타로 결과처럼 뺐다(사주톡 타로 흐름 12-13) — 끝나지 않은 상담은 6시간 안이면 보관함이 대화 화면으로 보낸다
  assert.ok(!s.includes("/saju/reading?id=${reading.id}"));
  assert.ok(readFileSync("app/readings/page.tsx", "utf8").includes("/saju/reading?id=${r.id}&from=history"));
});

test("마저 하기(대화·연장) 라우트는 닫지 않는다", () => {
  for (const f of ["app/api/consultations/saju/chat/route.ts", "app/api/readings/[id]/extend/route.ts"]) {
    assert.ok(!readFileSync(f, "utf8").includes("sajuConsultClosedResponse"), f);
  }
});

test("대화 속 사주 상담 추천 카드는 안 그린다", async () => {
  const { isRecoAttachable } = await import("../reco-utils.ts");
  for (const p of ["saju:good_days", "saju:nature", "saju:choice", "continue"] as const) {
    assert.equal(isRecoAttachable(p), false, p);
  }
  for (const p of ["tarot:relationship_5", "tarot:clarifier", "extend"] as const) {
    assert.equal(isRecoAttachable(p), true, p);
  }
  // 새 답·복원 두 자리 모두
  for (const f of ["app/tarot/reading/page.tsx", "app/(consultations)/saju/reading/page.tsx"]) {
    assert.equal(readFileSync(f, "utf8").match(/!isRecoAttachable\(r?p\)/g)?.length, 2, f);
  }
});
