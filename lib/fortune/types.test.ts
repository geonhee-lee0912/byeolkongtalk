import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FORTUNE_CONFIG,
  FORTUNE_CATEGORY,
  FORTUNE_CHIPS,
  DEFAULT_FORTUNE_CHIP,
  SAJU_SINGLE_COST,
  fortuneListAt,
  fortuneProductsByCategory,
  parseFortuneChip,
  type FortuneType,
} from "./types.ts";
import { WELCOME_BONUS_STARS } from "../constants.ts";

// 진열은 날짜에 따라 바뀐다(연도별 판 — lib/fortune/yearly.ts). 날짜를 고정해 본다.
const NOV = new Date("2026-11-15T03:00:00Z"); // 판 하나씩
const DEC = new Date("2026-12-15T03:00:00Z"); // 다음 해 판이 같이 보이는 달

test("오늘의 운세는 완전 무료 — 무료 한도·유료 전환 없음", () => {
  const daily = FORTUNE_CONFIG.daily;
  assert.equal(daily.cost, 0);
  assert.equal(daily.freeLimit, undefined);
  assert.equal(daily.paidCost, undefined);
});

test("진열 상품이 정확한 카테고리에 매핑된다", () => {
  assert.equal(FORTUNE_CATEGORY.compat, "love_relation");
  assert.equal(FORTUNE_CATEGORY.compat_social, "love_relation");
  assert.equal(FORTUNE_CATEGORY.saju_full, "timing");
  assert.equal(FORTUNE_CATEGORY.monthly, "timing");
  assert.equal(FORTUNE_CATEGORY.good_days, "timing");
  assert.equal(FORTUNE_CATEGORY.daily, "free");
});

test("연애·관계 = 궁합 2종 + 신규 3종 (진열 순서 보존)", () => {
  const love = fortuneProductsByCategory("love_relation", NOV).map((f) => f.type);
  assert.deepEqual(love, ["compat", "compat_social", "love_self", "love_year", "marriage"]);
});

test("신규 칩 — 나·돈일·재미 매핑", () => {
  assert.deepEqual(
    fortuneProductsByCategory("identity", NOV).map((f) => f.type),
    ["nature_self", "talent_path", "user_manual", "element_balance", "life_full"]
  );
  assert.deepEqual(
    fortuneProductsByCategory("money_work", NOV).map((f) => f.type),
    ["wealth_vessel", "wealth_year", "career_timing"]
  );
  assert.deepEqual(
    fortuneProductsByCategory("fun", NOV).map((f) => f.type),
    ["fact_bomb", "past_life", "saju_report_card", "life_graph"]
  );
});

test("타이밍엔 daily 없음, 2026 사주 포함", () => {
  const timing = fortuneProductsByCategory("timing", NOV).map((f) => f.type);
  assert.ok(!timing.includes("daily"));
  assert.ok(timing.includes("saju_full"));
});

test("2027년 사주 분석 — 12월엔 타이밍 칩, 2026 사주 바로 앞", () => {
  const timing = fortuneProductsByCategory("timing", DEC).map((f) => f.type);
  assert.equal(timing.indexOf("saju_2027") + 1, timing.indexOf("saju_full"));
  const c = FORTUNE_CONFIG.saju_2027;
  assert.equal(c.label, "2027년 사주 분석");
  assert.equal(c.href, "/fortune/saju_2027");
  assert.equal(c.emotionTag, "fortune:saju_2027");
  assert.equal(c.active, true);
  assert.equal(FORTUNE_CATEGORY.saju_2027, "timing");
});

test("2탭 유료 전용화 — 무료 칩 제거 · daily 진열 은퇴", () => {
  assert.ok(!fortuneListAt(DEC).some((f) => f.type === "daily"), "진열에 daily 없음");
  assert.ok(!FORTUNE_CHIPS.some((c) => c.key === "free"), "FORTUNE_CHIPS 에 free 칩 없음");
  assert.equal(FORTUNE_CONFIG.daily.active, false, "daily active:false 은퇴");
  assert.equal(FORTUNE_CATEGORY.daily, "free", "daily category 레코드는 보존");
});

test("칩 5개 · 순서 · 기본은 연애·관계", () => {
  assert.deepEqual(
    FORTUNE_CHIPS.map((c) => c.key),
    ["love_relation", "identity", "fun", "money_work", "timing"]
  );
  assert.equal(DEFAULT_FORTUNE_CHIP, "love_relation");
});

test("parseFortuneChip — 진열 칩 키만 통과, 나머지는 null", () => {
  for (const c of FORTUNE_CHIPS) assert.equal(parseFortuneChip(c.key), c.key);
  assert.equal(parseFortuneChip("fun"), "fun");
  // 진열 안 하는 카테고리·임의값·배열·빈값은 기본 칩으로 떨어지게 null
  assert.equal(parseFortuneChip("free"), null);
  assert.equal(parseFortuneChip("FUN"), null);
  assert.equal(parseFortuneChip("__proto__"), null);
  assert.equal(parseFortuneChip(""), null);
  assert.equal(parseFortuneChip(undefined), null);
  assert.equal(parseFortuneChip(["fun", "timing"]), null);
});

// 2026-10 메뉴판·별경제 §3-3 — 사주 단품 16종은 미끼 가격, 큰 상품 셋만 따로.
test("사주 단품 16종 = SAJU_SINGLE_COST(10) · 궁합 40 · 2026·2027 사주 60 · 평생 70", () => {
  const special: Partial<Record<FortuneType, number>> = { compat: 40, saju_full: 60, saju_2027: 60, life_full: 70 };
  const singles = fortuneListAt(NOV).filter((f) => !(f.type in special));
  assert.equal(singles.length, 16);
  for (const f of singles) assert.equal(f.cost, SAJU_SINGLE_COST, f.type);
  for (const [type, cost] of Object.entries(special)) {
    assert.equal(FORTUNE_CONFIG[type as FortuneType].cost, cost, type);
  }
  assert.equal(SAJU_SINGLE_COST, 10);
});

test("사주 단품은 가입 선물 별로 바로 살 수 있다", () => {
  assert.ok(SAJU_SINGLE_COST <= WELCOME_BONUS_STARS);
});
