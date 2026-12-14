import { test } from "node:test";
import assert from "node:assert/strict";
import { validateProfile, profileRowToSaju, withEffectiveRelation } from "./profile-input.ts";

// 음력 1996-01-29 본인 — 1996 정월은 29일이라 이 날이 마지막 날.
const BASE = {
  displayName: "나",
  relationType: "self",
  birthDate: "1996-01-29",
  birthTime: null,
  isLunarInput: true,
  isLeapMonth: false,
  gender: "female",
};
const errOf = (o: Record<string, unknown>, opts?: { optionalBirth?: boolean; now?: Date }) => {
  const r = validateProfile({ ...BASE, ...o }, opts);
  return "error" in r ? r.error : null;
};

test("validateProfile — 그달에 없는 음력 30·31일, 그해에 없는 윤달은 invalid_lunar_date", () => {
  assert.equal(errOf({ birthDate: "1996-01-30" }), "invalid_lunar_date");
  assert.equal(errOf({ birthDate: "1996-01-31" }), "invalid_lunar_date");
  assert.equal(errOf({ birthDate: "1996-03-01", isLeapMonth: true }), "invalid_lunar_date", "1996 은 윤달 없음");
});

test("validateProfile — 실존 음력 날짜·윤달은 통과", () => {
  assert.equal(errOf({}), null, "음력 1996-01-29");
  assert.equal(errOf({ birthDate: "1990-05-01", isLeapMonth: true }), null, "1990 윤5월");
  assert.equal(errOf({ birthDate: "1996-01-30", isLunarInput: false }), null, "양력 1/30 은 정상");
});

test("validateProfile — DATE 컬럼에 못 들어가는 Y-M-D 는 invalid_birth_date (양력·음력 공통)", () => {
  assert.equal(errOf({ birthDate: "2023-02-29", isLunarInput: false }), "invalid_birth_date");
  // 음력 1997-02-29 는 실존하지만(음력 달은 늘 29일 이상) 1997-02-29 는 그레고리력에 없다.
  assert.equal(errOf({ birthDate: "1997-02-29" }), "invalid_birth_date");
});

test("validateProfile — 범위 밖 시각은 날짜 오류가 아니라 invalid_birth_time", () => {
  assert.equal(errOf({ birthTime: "24:00" }), "invalid_birth_time");
  assert.equal(errOf({ birthTime: "09:30" }), null);
});

test("validateProfile — optionalBirth 모드도 생일이 있으면 같은 판정, 없으면 통과", () => {
  assert.equal(errOf({ birthDate: "1996-01-30" }, { optionalBirth: true }), "invalid_lunar_date");
  assert.equal(errOf({ birthDate: null }, { optionalBirth: true }), null);
});

test("validateProfile — 연도가 엔진 범위 밖이면 양·음력 모두 거부 (양력 라벨은 ③ 에서만 나온다)", () => {
  assert.equal(errOf({ birthDate: "0001-01-01", isLunarInput: false }), "invalid_birth_date");
  assert.equal(errOf({ birthDate: "0000-01-01" }), "invalid_lunar_date");
});

test("validateProfile — optionalBirth: 시각 범위 밖은 거부, 생일이 빈 문자열이면 판정 생략", () => {
  assert.equal(errOf({ birthTime: "24:00" }, { optionalBirth: true }), "invalid_birth_time");
  assert.equal(errOf({ birthDate: "", birthTime: "24:00" }, { optionalBirth: true }), null);
});

test("validateProfile — 양력 + isLeapMonth:true 는 통과 (양력이면 엔진·읽는 쪽 모두 윤달 플래그를 무시)", () => {
  assert.equal(errOf({ birthDate: "1996-01-30", isLunarInput: false, isLeapMonth: true }), null);
});

const ROW = {
  birth_date: "1996-01-29",
  birth_time: null,
  is_lunar_input: true,
  is_leap_month: false,
  gender: "female",
};

test("profileRowToSaju — 유효 행은 사주, DB 시각 형식(HH:MM:SS)도 그대로", () => {
  const r = profileRowToSaju(ROW);
  assert.equal(r.error, null);
  assert.equal(r.saju?.input.inputCalendar, "lunar");
  assert.equal(profileRowToSaju({ ...ROW, birth_time: "09:30:00" }).saju?.input.hourKnown, true);
});

test("profileRowToSaju — 계산 못 하는 행은 throw 대신 saju null + error", () => {
  const r = profileRowToSaju({ ...ROW, birth_date: "1996-01-30" });
  assert.equal(r.saju, null);
  assert.ok(r.error instanceof Error);
});

test("profileRowToSaju — 생일 없는 행은 saju·error 둘 다 null", () => {
  assert.deepEqual(profileRowToSaju({ ...ROW, birth_date: null }), { saju: null, error: null });
});

test("계약 — validateProfile 을 통과한 생일은 저장 후 profileRowToSaju 가 계산한다", () => {
  for (const o of [
    {},
    { birthDate: "1990-05-01", isLeapMonth: true, birthTime: "09:30" },
    { birthDate: "2008-02-29", isLunarInput: false, birthTime: "23:30" },
  ]) {
    const v = validateProfile({ ...BASE, ...o });
    assert.ok(!("error" in v), JSON.stringify(o));
    const r = profileRowToSaju({
      birth_date: v.birthDate,
      birth_time: v.birthTime === null ? null : `${v.birthTime}:00`, // DB TIME 은 HH:MM:SS 로 돌아온다
      is_lunar_input: v.isLunarInput,
      is_leap_month: v.isLeapMonth,
      gender: v.gender,
    });
    assert.notEqual(r.saju, null, JSON.stringify(o));
  }
});

// ── 만 14세 미만 본인 생년월일 거부 (동의 게이트 Task 9) ──
// 오늘 = KST 2026-12-11. now 를 주입해 시계에 안 기댄다.
const NOW = new Date("2026-12-11T12:00:00+09:00");
const SOLAR_SELF = { relationType: "self", isLunarInput: false };
const ageErr = (o: Record<string, unknown>, now: Date = NOW, optionalBirth = false) =>
  errOf({ ...SOLAR_SELF, ...o }, { optionalBirth, now });

test("under_14 — self 생일이 13세 364일이면 거부, 정확히 14세 생일 당일은 통과", () => {
  assert.equal(ageErr({ birthDate: "2012-12-12" }), "under_14");
  assert.equal(ageErr({ birthDate: "2012-12-11" }), null);
  assert.equal(ageErr({ birthDate: "2000-01-01" }), null);
});

test("under_14 — partner(남의 생일)는 나이를 보지 않는다", () => {
  assert.equal(ageErr({ relationType: "partner", birthDate: "2020-01-01" }), null);
  assert.equal(ageErr({ relationType: "family", birthDate: "2020-01-01" }), null);
});

test("under_14 — optionalBirth 모드도 self 면 거부, 생일 없으면 통과", () => {
  assert.equal(ageErr({ birthDate: "2015-05-05" }, NOW, true), "under_14");
  assert.equal(ageErr({ birthDate: null }, NOW, true), null);
});

test("under_14 — 날짜는 KST 기준(UTC 로 보면 어제)", () => {
  // UTC 12-10 15:30 = KST 12-11 00:30 → 2012-12-11 생은 이미 만 14세
  const kstMorning = new Date("2026-12-10T15:30:00Z");
  assert.equal(ageErr({ birthDate: "2012-12-11" }, kstMorning), null);
  // UTC 12-10 14:30 = KST 12-10 23:30 → 아직 13세
  assert.equal(ageErr({ birthDate: "2012-12-11" }, new Date("2026-12-10T14:30:00Z")), "under_14");
});

test("under_14 — 2/29 생은 평년엔 3/1 에 한 살 먹는다", () => {
  assert.equal(ageErr({ birthDate: "2012-02-29" }, new Date("2026-02-28T12:00:00+09:00")), "under_14");
  assert.equal(ageErr({ birthDate: "2012-02-29" }, new Date("2026-03-01T12:00:00+09:00")), null);
  // 14번째 생일이 평년(2098)에 오는 2/29 생 — 2/28 까지 13세, 3/1 부터 14세
  assert.equal(ageErr({ birthDate: "2084-02-29" }, new Date("2098-02-28T12:00:00+09:00")), "under_14");
  assert.equal(ageErr({ birthDate: "2084-02-29" }, new Date("2098-03-01T12:00:00+09:00")), null);
});

test("under_14 — 음력 입력은 양력으로 바꿔서 본다", () => {
  // 음력 2012-11-01 = 양력 2012-12-14 → 숫자 그대로면 12-11 이전이라 통과해 버린다
  assert.equal(ageErr({ isLunarInput: true, birthDate: "2012-11-01" }), "under_14");
  // 음력 2012-10-01 = 양력 2012-11-14 → 만 14세
  assert.equal(ageErr({ isLunarInput: true, birthDate: "2012-10-01" }), null);
});

test("under_14 — 기존 저장 행 읽기(profileRowToSaju)는 나이를 보지 않는다", () => {
  const r = profileRowToSaju({
    birth_date: "2020-01-01", birth_time: null, is_lunar_input: false, is_leap_month: false, gender: "female",
  });
  assert.equal(r.error, null);
  assert.ok(r.saju);
});

test("withEffectiveRelation — 대표 행은 body.relationType 이 friend 여도 self 로 검증된다", () => {
  const body = { ...BASE, relationType: "friend", isLunarInput: false, birthDate: "2015-05-05" };
  assert.equal(validateProfile(body, { now: NOW }) && "error" in validateProfile(body, { now: NOW }), false, "그대로면 통과(구멍)");
  const eff = validateProfile(withEffectiveRelation(body, true), { now: NOW });
  assert.deepEqual("error" in eff ? eff.error : null, "under_14");
  assert.equal(withEffectiveRelation(body, false), body, "대표 아니면 그대로");
});
