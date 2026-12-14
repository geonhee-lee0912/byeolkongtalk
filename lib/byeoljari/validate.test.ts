import { test } from "node:test";
import assert from "node:assert/strict";
import { isAtLeast14, isValidBirthDate, isValidBirthTime } from "./validate.ts";

test("isValidBirthDate — 유효한 양력 날짜", () => {
  assert.equal(isValidBirthDate("1990-05-15"), true);
  assert.equal(isValidBirthDate("2000-02-29"), true); // 400년 윤년
  assert.equal(isValidBirthDate("2024-02-29"), true); // 4년 윤년
  assert.equal(isValidBirthDate("2026-12-31"), true);
});

test("isValidBirthDate — 캘린더상 무효", () => {
  assert.equal(isValidBirthDate("2026-13-45"), false); // 월>12
  assert.equal(isValidBirthDate("2026-00-10"), false); // 월 0
  assert.equal(isValidBirthDate("2026-02-30"), false); // 2월 30일
  assert.equal(isValidBirthDate("2026-04-31"), false); // 4월 31일 없음
  assert.equal(isValidBirthDate("2026-02-29"), false); // 비윤년 2/29
  assert.equal(isValidBirthDate("1900-02-29"), false); // 100년=비윤년
  assert.equal(isValidBirthDate("2026-01-00"), false); // 일 0
});

test("isValidBirthDate — 형식 오류", () => {
  assert.equal(isValidBirthDate("1990-5-15"), false); // 자리수
  assert.equal(isValidBirthDate("abc"), false);
  assert.equal(isValidBirthDate(""), false);
  assert.equal(isValidBirthDate("1990/05/15"), false);
});

test("isValidBirthTime — 유효", () => {
  assert.equal(isValidBirthTime("00:00"), true);
  assert.equal(isValidBirthTime("09:30"), true);
  assert.equal(isValidBirthTime("23:59"), true);
});

test("isValidBirthTime — 무효", () => {
  assert.equal(isValidBirthTime("24:00"), false);
  assert.equal(isValidBirthTime("12:60"), false);
  assert.equal(isValidBirthTime("9:30"), false); // 자리수
  assert.equal(isValidBirthTime("abc"), false);
  assert.equal(isValidBirthTime(""), false);
});

// 기준 시각은 한국 날짜로 읽는다 — KST 2026-12-11 00:00 = UTC 2026-12-10 15:00
const KST_1211 = new Date("2026-12-10T15:00:00Z");

test("isAtLeast14 — 생일 당일부터 만 14세, 전날까지는 아직", () => {
  assert.equal(isAtLeast14("2012-12-11", KST_1211), true); // 당일
  assert.equal(isAtLeast14("2012-12-12", KST_1211), false); // 하루 모자람
  assert.equal(isAtLeast14("2012-12-10", KST_1211), true);
  assert.equal(isAtLeast14("2020-01-01", KST_1211), false);
  assert.equal(isAtLeast14("1990-05-15", KST_1211), true);
});

test("isAtLeast14 — 오늘은 UTC 가 아니라 한국 날짜", () => {
  // UTC 로는 12-10 이지만 한국은 이미 12-11 이다
  assert.equal(isAtLeast14("2012-12-11", new Date("2026-12-10T15:00:00Z")), true);
  // 한국 12-10 23:59 는 아직 12-10
  assert.equal(isAtLeast14("2012-12-11", new Date("2026-12-10T14:59:00Z")), false);
});

test("isAtLeast14 — 2월 29일생은 평년엔 3월 1일에 찬다(월·일 단순 비교)", () => {
  assert.equal(isAtLeast14("2012-02-29", new Date("2026-02-28T03:00:00Z")), false);
  assert.equal(isAtLeast14("2012-02-29", new Date("2026-03-01T03:00:00Z")), true);
  assert.equal(isAtLeast14("2012-02-29", new Date("2026-02-27T03:00:00Z")), false);
});
