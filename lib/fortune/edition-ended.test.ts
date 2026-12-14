// 팔지 않는 연도별 판(1월의 지난해 판·아직 안 연 판)을 사려 하면 구매 라우트가 'edition_ended' 로 거절한다 —
// 화면이 '판매 끝'을 안내하고 지금 판으로 바꾸는 신호다(lib/fortune/yearly.ts). 별 차감·리딩 생성 전에 끊긴다.
// 실제 라우트를 가짜 DB 위에서 돌린다(하네스는 compat-self-name.test.ts 와 같다).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { NextRequest } from "next/server";
import type * as Fakes from "./compat-self-name.fakes.ts";

globalThis.fetch = (async (input: unknown) => {
  throw new Error(`edition-ended.test: 네트워크 호출 금지 — ${String(input)}`);
}) as typeof fetch;

type ResolveResult = { url: string; format?: string | null; shortCircuit?: boolean };
type RegisterHooks = (hooks: {
  resolve: (
    specifier: string,
    context: { parentURL?: string },
    nextResolve: (specifier: string, context?: unknown) => ResolveResult,
  ) => ResolveResult;
}) => unknown;
const registerHooks = (nodeModule as unknown as { registerHooks?: RegisterHooks }).registerHooks;

const FAKES_URL = new URL("./compat-self-name.fakes.ts", import.meta.url).href;
// 동의 게이트는 이 테스트의 관심사가 아니다 — 통과 스텁으로 바꾼다(게이트는 lib/consent/require.test.ts 가 본다)
const CONSENT_STUB_URL = new URL("../consent/require.passthrough.ts", import.meta.url).href;
const FAKED = ["supabase", "session", "stars", "reading-dedupe", "ratelimit", "logger", "meta-capi", "claude"].map(
  (m) => `/lib/${m}.ts`,
);

let loaded: Promise<{ fakes: typeof Fakes; fortune: (r: NextRequest) => Promise<Response> }> | null = null;
function load() {
  loaded ??= loadOnce();
  return loaded;
}
async function loadOnce() {
  registerHooks!({
    resolve(specifier, context, nextResolve) {
      if (specifier === "next/server" && context.parentURL?.includes("/app/api/fortune/create/route.ts")) {
        return { url: FAKES_URL, shortCircuit: true };
      }
      const r = nextResolve(specifier, context);
      if (r.url.endsWith("/lib/consent/require.ts")) return { ...r, url: CONSENT_STUB_URL };
      return FAKED.some((suffix) => r.url.endsWith(suffix)) ? { ...r, url: FAKES_URL } : r;
    },
  });
  const fakes = (await import(FAKES_URL)) as typeof Fakes;
  const fortune = (await import("@/app/api/fortune/create/route")).POST;
  return { fakes, fortune };
}

const post = (body: unknown) =>
  new NextRequest("http://localhost/api/fortune/create", { method: "POST", body: JSON.stringify(body) });

test("팔지 않는 판(2100년 판)은 edition_ended — 리딩·AI 호출 전에 끊긴다", async () => {
  const { fakes, fortune } = await load();
  fakes.reset();
  for (const type of ["love_year_2100", "saju_2100"]) {
    const res = await fortune(post({ type, profileId: "me" }));
    assert.equal(res.status, 400, type);
    assert.deepEqual(await res.json(), { error: "edition_ended" }, type);
  }
  assert.equal(fakes.state.readings.length, 0);
  assert.equal(fakes.state.prompts.length, 0);
});

test("모르는 상품 키는 그대로 invalid_type", async () => {
  const { fortune } = await load();
  for (const type of ["love_year_2025", "nope", "constructor"]) {
    const res = await fortune(post({ type, profileId: "me" }));
    assert.equal(res.status, 400, type);
    assert.deepEqual(await res.json(), { error: "invalid_type" }, type);
  }
});
