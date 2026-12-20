import { test } from "node:test";
import assert from "node:assert/strict";
import { daysAgoKstIso } from "../admin-time.ts";
import { ASSUMED_FREE_STAR_COST_WON } from "../admin.ts";
import {
  referralFlag, referralCounts, referralDailyRows, kstDateAxis,
  dashboardReferralLine, referralPeriod, starCostWon,
} from "./referral.ts";

test("referralFlag — 24시간 5명 초과는 burst, 5명은 아님", () => {
  assert.equal(referralFlag({ granted: 6, granted24h: 6, friendsWithReadings: 6 }), "burst");
  assert.equal(referralFlag({ granted: 5, granted24h: 5, friendsWithReadings: 5 }), null);
});
test("referralFlag — 3명 이상인데 상담 0이면 no_readings, 2명이면 아님, 1명이라도 상담하면 아님", () => {
  assert.equal(referralFlag({ granted: 3, granted24h: 0, friendsWithReadings: 0 }), "no_readings");
  assert.equal(referralFlag({ granted: 2, granted24h: 0, friendsWithReadings: 0 }), null);
  assert.equal(referralFlag({ granted: 3, granted24h: 0, friendsWithReadings: 1 }), null);
});
test("referralFlag — 둘 다 걸리면 burst 가 먼저", () => {
  assert.equal(referralFlag({ granted: 6, granted24h: 6, friendsWithReadings: 0 }), "burst");
});
test("referralCounts — 문자열 bigint·빈 칸·행 없음", () => {
  assert.equal(referralCounts({ link_openers: "12", granted: null }).linkOpeners, 12);
  assert.equal(referralCounts({ link_openers: "12", granted: null }).granted, 0);
  assert.deepEqual(Object.values(referralCounts(undefined)), [0, 0, 0, 0, 0, 0, 0, 0]);
});
test("referralDailyRows — 빈 날 0, 날짜 순서는 축 그대로", () => {
  const rows = referralDailyRows([{ d: "2026-12-19", signups: 2 }], ["2026-12-18", "2026-12-19"]);
  assert.deepEqual(rows.map((r) => [r.date, r.signups]), [["2026-12-18", 0], ["2026-12-19", 2]]);
});
test("kstDateAxis — KST 자정 기준, 오늘 포함", () => {
  const now = new Date("2026-12-19T15:30:00Z"); // KST 12-20 00:30
  assert.deepEqual(kstDateAxis("2026-12-17T15:00:00Z", now), ["2026-12-18", "2026-12-19", "2026-12-20"]);
});
test("dashboardReferralLine — 정한 문구", () => {
  const z = referralCounts(undefined);
  assert.equal(
    dashboardReferralLine({ ...z, signups: 2, granted: 1, linkOpeners: 9 }, { ...z, signups: 1, linkOpeners: 4 }),
    "친구 초대 — 오늘 가입 2 · 별 받음 1 · 링크 연 사람 9 (어제 가입 1 · 별 받음 0 · 링크 연 사람 4)",
  );
});
test("referralPeriod — 기본 7, 모르는 값 7, all 은 since null", () => {
  assert.equal(referralPeriod(undefined).key, "7");
  assert.equal(referralPeriod("zzz").key, "7");
  assert.equal(referralPeriod("all").since, null);
  assert.equal(referralPeriod("30").since, daysAgoKstIso(29));
});
test("referralPeriod — dailySince: 7·30 은 since, all 은 29일 전", () => {
  assert.equal(referralPeriod("7").dailySince, referralPeriod("7").since);
  assert.equal(referralPeriod("30").dailySince, referralPeriod("30").since);
  assert.equal(referralPeriod("all").dailySince, daysAgoKstIso(29));
});
test("starCostWon — 별 × 가정 원가", () => {
  assert.equal(starCostWon(10), 10 * ASSUMED_FREE_STAR_COST_WON);
});
