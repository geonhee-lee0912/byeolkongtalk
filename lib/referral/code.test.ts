import { test } from "node:test";
import assert from "node:assert/strict";
import { generateReferralCode, isValidReferralCode, hasReferralMarker } from "./code.ts";

test("생성한 코드는 8글자·허용 글자만", () => {
  for (let i = 0; i < 200; i++) assert.match(generateReferralCode(), /^[23456789abcdefghjkmnpqrstuvwxyz]{8}$/);
});
test("이상한 코드는 거절", () => {
  for (const bad of ["", "abc", "ABCDEFGH", "abcdefg1", "abcdefgo", "abcd efg", "abcdefghj", null, 12345678, "../admin"])
    assert.equal(isValidReferralCode(bad), false);
  assert.equal(isValidReferralCode("k7m2p9qa"), true);
});
test("쿠키 문자열에서 초대 표시 찾기", () => {
  assert.equal(hasReferralMarker("a=1; byeolkong_ref=k7m2p9qa; b=2"), true);
  assert.equal(hasReferralMarker("byeolkong_ref=BAD!"), false);
  assert.equal(hasReferralMarker("byeolkong_refx=k7m2p9qa"), false);
  assert.equal(hasReferralMarker(""), false);
});
