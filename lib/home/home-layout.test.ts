import { test } from "node:test";
import assert from "node:assert/strict";
import { LOVE_TAGS, OTHER_TAGS } from "@/lib/emotions";
import { FORTUNE_CONFIG } from "@/lib/fortune/types";
import {
  HOME_LOVE_BIG,
  HOME_LOVE_SMALL,
  HOME_MORE_TAGS,
  HOME_SAJU_PICKS,
  homeSajuName,
  homeYearSection,
  wantsYearFocus,
} from "./home-layout";

test("광고 착지 — focus=year 일 때만 2027 칸으로", () => {
  assert.equal(wantsYearFocus("?focus=year"), true);
  assert.equal(wantsYearFocus("?utm_source=fb&utm_content=newyear_2027&focus=year&fbclid=abc"), true);
  assert.equal(wantsYearFocus("?focus=year&utm_source=fb"), true);
  assert.equal(wantsYearFocus(""), false);
  assert.equal(wantsYearFocus("?focus="), false);
  assert.equal(wantsYearFocus("?focus=love"), false);
  assert.equal(wantsYearFocus("?utm_content=year"), false);
});

test("홈 고민 배치 — 새해 고민을 뺀 10개를 한 번씩", () => {
  const all = [...HOME_LOVE_BIG, ...HOME_LOVE_SMALL, ...HOME_MORE_TAGS];
  assert.equal(new Set(all).size, 10);
  assert.deepEqual([...all].sort(), [...LOVE_TAGS, ...OTHER_TAGS].sort());
});

test("홈 사주 추천 3개는 진열 중", () => {
  for (const t of HOME_SAJU_PICKS) assert.ok(FORTUNE_CONFIG[t].active, t);
});

test("사주 추천 카드 이름 — 시안대로 궁합은 짧게, 나머지는 상품 이름 그대로", () => {
  assert.deepEqual(HOME_SAJU_PICKS.map((t) => homeSajuName(FORTUNE_CONFIG[t])), ["내 연애 사주", "결혼운·시기", "궁합 분석"]);
});

test("연도 칸 — 11/30 은 2026·NEW 없음, 12/1 부터 2027·NEW, 2/1 에 NEW 뗌", () => {
  const nov = homeYearSection(new Date("2026-11-30T14:59:00Z"));
  assert.equal(nov.year, 2026);
  assert.equal(nov.showNew, false);
  const dec = homeYearSection(new Date("2026-11-30T15:00:00Z"));
  assert.equal(dec.year, 2027);
  assert.equal(dec.showNew, true);
  assert.equal(dec.tarotLabel, "2027년, 나 어떻게 될까");
  assert.deepEqual(dec.saju.map((f) => f.label), ["2027년 나의 연애 흐름", "2027년 사주 분석"]);
  assert.equal(homeYearSection(new Date("2027-01-31T14:59:00Z")).showNew, true);
  assert.equal(homeYearSection(new Date("2027-01-31T15:00:00Z")).showNew, false);
});
