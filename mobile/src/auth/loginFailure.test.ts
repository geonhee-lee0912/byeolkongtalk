import assert from "node:assert/strict";
import { test } from "node:test";
import { loginFailureAlert, loginFailureLog } from "./loginFailure.ts";

test("SDK 오류 사유가 그대로 남는다", () => {
  const log = loginFailureLog("kakao", "ios", Object.assign(new Error("ClientFailed(Unknown): An error occurred"), { code: "RNKakaoLogins" }));
  assert.equal(log.level, "warn");
  assert.equal(log.message, "app_login_failed kakao: ClientFailed(Unknown): An error occurred");
  assert.equal(log.route, "app:login:kakao");
  assert.deepEqual(log.context, { platform: "ios", code: "RNKakaoLogins", status: null });
});

test("서버 단계 실패는 상태 코드도 남는다", () => {
  const log = loginFailureLog("apple", "ios", Object.assign(new Error("invalid"), { code: "invalid", status: 401 }));
  assert.equal(log.fingerprint, "app_login_failed_apple");
  assert.deepEqual(log.context, { platform: "ios", code: "invalid", status: 401 });
});

test("긴 문구는 자르고, Error 가 아니어도 죽지 않는다", () => {
  assert.equal(loginFailureLog("kakao", "android", new Error("x".repeat(1000))).message.length, 300);
  assert.equal(loginFailureLog("kakao", "android", null).message, "app_login_failed kakao: null");
  assert.equal(loginFailureLog("kakao", "android", "문자열").message, "app_login_failed kakao: 문자열");
});

test("애플 로그인 창의 '알 수 없는 오류'만 다시 누르기·카카오 안내로 바꾼다", () => {
  const unknown = Object.assign(new Error("The authorization attempt failed for an unknown reason"), { code: "ERR_REQUEST_UNKNOWN" });
  assert.deepEqual(loginFailureAlert("apple", unknown), {
    title: "애플 로그인이 잠깐 안 되고 있어",
    body: "한 번 더 눌러 보거나 카카오로 들어와줘",
  });
  const plain = { title: "로그인이 안 됐어", body: "잠시 후 다시 시도해줘" };
  // 같은 코드라도 카카오는, 애플이라도 서버 단계 실패·다른 코드는 그대로
  assert.deepEqual(loginFailureAlert("kakao", unknown), plain);
  assert.deepEqual(loginFailureAlert("apple", Object.assign(new Error("invalid"), { code: "invalid", status: 401 })), plain);
  assert.deepEqual(loginFailureAlert("apple", Object.assign(new Error("x"), { code: "ERR_REQUEST_FAILED" })), plain);
  assert.deepEqual(loginFailureAlert("apple", null), plain);
});
