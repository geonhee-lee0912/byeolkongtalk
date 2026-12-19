// 가입 처리(onNewUser)는 테스트에서 가짜로 바뀌어 유닛으로 못 돈다 → 소스 계약으로 잠근다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../auth/sign-in-deps.ts", import.meta.url), "utf8");
const callStart = src.indexOf("recordReferralOnSignUp({");
const callEnd = callStart < 0 ? -1 : src.indexOf("});", callStart);
const callArgs = callStart < 0 || callEnd < 0 ? "" : src.slice(callStart, callEnd);

test("acq 쿠키가 있어도 초대 쿠키로 대기를 적는다 — 초대 쿠키만 읽고 호출 인자에 acq 가 없다", () => {
  assert.ok(callStart >= 0 && callEnd > callStart, "recordReferralOnSignUp 호출이 있어야 한다");
  assert.match(src, /request\.cookies\.get\(REFERRAL_COOKIE\)/);
  assert.match(callArgs, /cookieValue:\s*request\.cookies\.get\(REFERRAL_COOKIE\)/);
  assert.doesNotMatch(callArgs, /ACQ_COOKIE|acq/i);
});

test("웰컴이 새로 나갔을 때만 — welcomeClaimed 를 넘기고, 웹 라우트가 켠 referral 옵션으로만 enabled", () => {
  assert.match(callArgs, /welcomeClaimed/);
  assert.match(callArgs, /enabled:\s*!!opts\.referral/);
});

test("대기 적기 실패는 가입을 막지 않는다 — try/catch 안에서 referral_pending 으로 로그, 쿠키 값은 로그에 없다", () => {
  const before = src.slice(0, callStart);
  assert.match(before.slice(before.lastIndexOf("try {")), /^try \{\s*$/m);
  const after = src.slice(callEnd, callEnd + 400);
  assert.match(after, /catch\s*\(err\)\s*\{[\s\S]*logError\(err,[\s\S]*step:\s*"referral_pending"/);
  assert.doesNotMatch(after.slice(0, after.indexOf("referral_pending")), /cookies\.get/);
});
