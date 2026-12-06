import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FORTUNE_CONFIG,
  FORTUNE_CATEGORY,
  DEFAULT_FORTUNE_CHIP,
  SAJU_SINGLE_COST,
  fortuneListAt,
  fortuneChips,
  fortuneProductsByCategory,
  parseFortuneChip,
  yearChipProducts,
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
  assert.equal(FORTUNE_CATEGORY.daily, "free");
});

// 2026-12-06 운영자 — 연도별 판은 연도 칩에만, 나머지 칩은 연애·궁합 · 나 · 재미 셋.
test("연도별 판 4종(연간 사주·연애·재물·취업)은 전부 연도 칩", () => {
  for (const t of ["saju_full", "saju_2027", "love_year", "wealth_year", "career_timing"] as const) {
    assert.equal(FORTUNE_CATEGORY[t], "year", t);
  }
});

test("연애·궁합 = 궁합 2종 + 내 연애 사주 + 결혼운 (연도 판 없음)", () => {
  assert.deepEqual(
    fortuneProductsByCategory("love_relation", DEC).map((f) => f.type),
    ["compat", "compat_social", "love_self", "marriage"]
  );
});

test("나 = 타고난 것 5종 + 재물 그릇 + 맨 끝 이번달 운세", () => {
  assert.deepEqual(
    fortuneProductsByCategory("identity", DEC).map((f) => f.type),
    ["nature_self", "talent_path", "user_manual", "element_balance", "life_full", "wealth_vessel", "monthly"]
  );
});

test("재미 칩은 그대로", () => {
  assert.deepEqual(
    fortuneProductsByCategory("fun", NOV).map((f) => f.type),
    ["fact_bomb", "past_life", "saju_report_card", "life_graph"]
  );
});

test("연도 칩 — 12월엔 다음 해 판 4개가 앞, 올해 판 4개는 따로(접는 줄)", () => {
  const { current, previous } = yearChipProducts(DEC);
  assert.deepEqual(current.map((f) => [f.type, f.year]), [
    ["saju_2027", 2027], ["love_year", 2027], ["wealth_year", 2027], ["career_timing", 2027],
  ]);
  assert.deepEqual(previous.map((f) => [f.type, f.year]), [
    ["saju_full", 2026], ["love_year", 2026], ["wealth_year", 2026], ["career_timing", 2026],
  ]);
});

test("연도 칩 — 1월이 되면 지난해 판이 없다", () => {
  const { current, previous } = yearChipProducts(new Date("2027-01-01T00:00:00+09:00"));
  assert.deepEqual(current.map((f) => f.year), [2027, 2027, 2027, 2027]);
  assert.deepEqual(previous, []);
});

test("연도 칩 이름은 지금 파는 최신 판 연도 — 12월 1일(한국 시간)에 넘어간다", () => {
  assert.equal(fortuneChips(NOV)[0].label, "2026년");
  assert.equal(fortuneChips(new Date("2026-11-30T23:59:59+09:00"))[0].label, "2026년");
  assert.equal(fortuneChips(new Date("2026-12-01T00:00:00+09:00"))[0].label, "2027년");
});

test("2탭 유료 전용화 — 무료 칩 제거 · daily 진열 은퇴", () => {
  assert.ok(!fortuneListAt(DEC).some((f) => f.type === "daily"), "진열에 daily 없음");
  assert.ok(!fortuneChips(DEC).some((c) => c.key === "free"), "칩에 free 없음");
  assert.equal(FORTUNE_CONFIG.daily.active, false, "daily active:false 은퇴");
  assert.equal(FORTUNE_CATEGORY.daily, "free", "daily category 레코드는 보존");
});

test("칩 4개 · 순서 · 기본은 연도 칩", () => {
  assert.deepEqual(
    fortuneChips(DEC).map((c) => [c.key, c.label]),
    [["year", "2027년"], ["love_relation", "연애·궁합"], ["identity", "나"], ["fun", "재미"]]
  );
  assert.equal(DEFAULT_FORTUNE_CHIP, "year");
});

test("모든 진열 상품이 칩 하나에 들어간다(빠지는 상품 없음)", () => {
  const shown = fortuneChips(DEC).flatMap((c) =>
    c.key === "year"
      ? [...yearChipProducts(DEC).current, ...yearChipProducts(DEC).previous]
      : fortuneProductsByCategory(c.key, DEC)
  );
  assert.equal(shown.length, fortuneListAt(DEC).length);
});

test("parseFortuneChip — 진열 칩 키만 통과, 나머지는 null", () => {
  for (const c of fortuneChips(DEC)) assert.equal(parseFortuneChip(c.key), c.key);
  assert.equal(parseFortuneChip("fun"), "fun");
  // 없어진 칩(12-06 운영자)·진열 안 하는 카테고리·임의값·배열·빈값은 기본 칩으로 떨어지게 null
  assert.equal(parseFortuneChip("timing"), null);
  assert.equal(parseFortuneChip("money_work"), null);
  assert.equal(parseFortuneChip("free"), null);
  assert.equal(parseFortuneChip("FUN"), null);
  assert.equal(parseFortuneChip("__proto__"), null);
  assert.equal(parseFortuneChip(""), null);
  assert.equal(parseFortuneChip(undefined), null);
  assert.equal(parseFortuneChip(["fun", "year"]), null);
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
