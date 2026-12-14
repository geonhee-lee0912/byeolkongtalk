// withdrawUser(lib/auth/withdraw-user.ts) — 라우트에서 떼어낸 탈퇴 핵심. 요청·쿠키·세션 없이 돈다(크론도 부른다).
// 라우트 테스트(withdraw-route.test.ts)와 같은 가짜(withdraw-route.fakes.ts)를 같은 방식으로 끼운다. 호출 순서·결과 모양·로그 route 를 함수 단위로 잠근다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as nodeModule from "node:module";
import type * as Fakes from "./withdraw-route.fakes.ts";
import type * as Core from "./withdraw-user.ts";

globalThis.fetch = (async (input: unknown) => {
  throw new Error(`withdraw-user.test: 네트워크 호출 금지 — ${String(input)}`);
}) as typeof fetch;

type ResolveResult = { url: string; format?: string | null; shortCircuit?: boolean };
type RegisterHooks = (hooks: {
  resolve: (
    specifier: string,
    context: unknown,
    nextResolve: (specifier: string, context?: unknown) => ResolveResult,
  ) => ResolveResult;
}) => unknown;
const registerHooks = (nodeModule as unknown as { registerHooks?: RegisterHooks }).registerHooks;

const FAKES_URL = new URL("./withdraw-route.fakes.ts", import.meta.url).href;
const FAKED = ["/lib/supabase.ts", "/lib/session.ts", "/lib/kakao.ts", "/lib/logger.ts", "/lib/auth/apple.ts"];

type Loaded = { core: typeof Core; fakes: typeof Fakes };
let loaded: Promise<Loaded> | null = null;
function load(): Promise<Loaded> {
  loaded ??= (async () => {
    registerHooks!({
      resolve(specifier, context, nextResolve) {
        const r = nextResolve(specifier, context);
        return FAKED.some((suffix) => r.url.endsWith(suffix)) ? { ...r, url: FAKES_URL } : r;
      },
    });
    const fakes = (await import(FAKES_URL)) as typeof Fakes;
    const core = (await import("./withdraw-user.ts")) as typeof Core;
    return { core, fakes };
  })();
  return loaded;
}

const KAKAO_ID = 4123456789;
const ACQ = { utm_source: "meta", utm_medium: "paid", utm_campaign: "c1", utm_content: "x", utm_term: null, landing_variant: "v1", referrer: null, first_seen_at: "2026-10-01T00:00:00Z" };
const kakaoRow = () => ({ provider: "kakao", provider_user_id: String(KAKAO_ID), apple_client_id: null, apple_refresh_token_enc: null });
const kakaoHash = createHash("sha256").update(String(KAKAO_ID)).digest("hex");

async function run(setup: (s: typeof Fakes.state) => void = () => {}, route = "cron/retention-purge") {
  const { core, fakes } = await load();
  fakes.reset();
  setup(fakes.state);
  const result = await core.withdrawUser(fakes.USER_ID, core.defaultWithdrawDeps(), { route, source: "consent_cleanup" });
  return { result, s: fakes.state, USER_ID: fakes.USER_ID };
}

test("카카오 회원 — 요청·세션·쿠키 없이 unlink → 유입 스냅샷 → 탈퇴 원장 → 회원 삭제 순서, { ok: true }", async () => {
  const { result, s, USER_ID } = await run((st) => {
    st.identities = [kakaoRow()];
    st.acquisition = ACQ;
  });
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(s.calls, [
    "select:user_identities",
    `unlinkKakao:${KAKAO_ID}`,
    "select:user_acquisition",
    "insert:account_withdrawals",
    "delete:users",
  ]);
  assert.deepEqual(s.inserts, [{ table: "account_withdrawals", row: { kakao_id_hash: kakaoHash, ...ACQ, source: "consent_cleanup" } }]);
  assert.deepEqual(s.deletes, [{ table: "users", filters: [["id", USER_ID]] }]);
});

test("실패는 { ok:false, status, error } 로 돌려준다 — 수단 조회 503 · unlink 503 · 삭제 500, 로그 route 는 ctx.route", async () => {
  const lookup = await run((st) => (st.identitiesError = { message: "boom", code: "XX000" }));
  assert.deepEqual(lookup.result, { ok: false, status: 503, error: "탈퇴 처리 중 문제가 생겼어. 잠시 후 다시 시도하거나 고객센터로 문의해줘" });
  assert.equal(lookup.s.logs[0].route, "cron/retention-purge");

  const unlink = await run((st) => {
    st.identities = [kakaoRow()];
    st.kakaoUnlink = { ok: false, alreadyUnlinked: false, status: 500, code: -1 };
  });
  assert.deepEqual(unlink.result, { ok: false, status: 503, error: "카카오 연결 해제에 실패했어. 잠시 후 다시 시도하거나 고객센터로 문의해줘" });
  assert.deepEqual(unlink.s.deletes, []);

  const del = await run((st) => {
    st.identities = [kakaoRow()];
    st.userDeleteError = { message: "fk", code: "23503" };
  }, "api/x");
  assert.deepEqual(del.result, { ok: false, status: 500, error: "탈퇴 처리 중 문제가 생겼어. 잠시 후 다시 시도하거나 고객센터로 문의해줘" });
  assert.equal(del.s.logs[0].route, "api/x");
});

test("교착(40P01) 1회는 삭제만 다시 해 { ok: true }", async () => {
  const { result, s } = await run((st) => {
    st.identities = [kakaoRow()];
    st.userDeleteErrorOnce = { message: "deadlock detected", code: "40P01" };
  });
  assert.deepEqual(result, { ok: true });
  assert.equal(s.deletes.length, 2);
});
