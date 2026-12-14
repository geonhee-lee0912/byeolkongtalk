// 계약: 그해 판을 그해 2월 이후에 사면 지난 달 칸을 돌아보는 말투로(설문·대화 대조 12-14 — 12월에 산 '올해 연애 흐름'이
// 지난 상·하반기를 예측처럼 썼다). 다음 해 판·1월·연도별 상품이 아닌 종목엔 붙지 않는다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { passedPeriodLine } from "./prompt.ts";

const kst = (iso: string) => new Date(`${iso}T03:00:00Z`); // 한국 시간 정오

test("그해 판 · 12월 → 1~11월은 지났고, 남은 건 12월과 다음 해 길목", () => {
  const l = passedPeriodLine("love_year", undefined, kst("2026-12-05"))!; // 첫 판 꼬리표 = 2026
  assert.ok(l.includes("오늘은 2026년 12월이야"));
  assert.ok(l.includes("1~11월은 이미 지났어"));
  assert.ok(l.includes("돌아보는 말투"));
  assert.ok(l.includes("남은 12월 한 달을 앞으로의 흐름으로"));
  assert.ok(!l.includes("다음 해로 넘어가는"), "올해 판이 다음 해를 예측하지 않게");
  assert.ok(l.startsWith("위의 \"오늘 날짜와 상관없이\"는 다음 해 판을 미리 살 때 얘기야"), "tone 과 부딪히지 않게 우선순위");
});

test("그해 판 · 8월 → 남은 8~12월만 앞으로", () => {
  const l = passedPeriodLine("wealth_year", 2027, kst("2027-08-10"))!;
  assert.ok(l.includes("1~7월은 이미 지났어"));
  assert.ok(l.includes("남은 8~12월을 앞으로의 흐름으로"));
});

test("사주 연간 분석 판에도 붙는다", () => {
  const l = passedPeriodLine("saju_2027", 2027, kst("2027-05-01"))!;
  assert.ok(l.includes("1~4월은 이미 지났어"));
  assert.ok(!l.includes("오늘 날짜와 상관없이"), "사주 연간 판엔 그 문장이 없어 우선순위 문구도 없다");
});

test("2월엔 '1월은'", () => {
  assert.ok(passedPeriodLine("love_year", 2027, kst("2027-02-10"))?.includes("2027년 중 1월은 이미 지났어"));
});

test("붙지 않는 경우 — 다음 해 판(12월에 산 2027판) · 1월 · 연도별 상품이 아닌 종목", () => {
  assert.equal(passedPeriodLine("love_year", 2027, kst("2026-12-05")), null);
  assert.equal(passedPeriodLine("love_year", 2027, kst("2027-01-20")), null);
  assert.equal(passedPeriodLine("monthly", undefined, kst("2026-12-05")), null);
});

test("한국 시간 기준 — 12월 31일 밤(UTC 로는 같은 날)과 1월 1일 새벽(UTC 로는 전날)", () => {
  assert.ok(passedPeriodLine("love_year", undefined, new Date("2026-12-31T14:00:00Z"))?.includes("2026년 12월"), "KST 12-31 23시");
  assert.equal(passedPeriodLine("love_year", undefined, new Date("2026-12-31T16:00:00Z")), null, "KST 2027-01-01 01시 — 2026판은 다음 해");
});
