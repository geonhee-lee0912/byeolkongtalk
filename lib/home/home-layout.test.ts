import { test } from "node:test";
import assert from "node:assert/strict";
import { LOVE_TAGS, OTHER_TAGS } from "@/lib/emotions";
import { FORTUNE_CONFIG } from "@/lib/fortune/types";
import {
  HOME_LOVE_BIG,
  HOME_LOVE_SMALL,
  HOME_MORE_TAGS,
  HOME_SAJU_PICKS,
  homeYearSection,
} from "./home-layout";

test("홈 고민 배치 — 새해 고민을 뺀 10개를 한 번씩", () => {
  const all = [...HOME_LOVE_BIG, ...HOME_LOVE_SMALL, ...HOME_MORE_TAGS];
  assert.equal(new Set(all).size, 10);
  assert.deepEqual([...all].sort(), [...LOVE_TAGS, ...OTHER_TAGS].sort());
});

test("홈 사주 추천 3개는 진열 중", () => {
  for (const t of HOME_SAJU_PICKS) assert.ok(FORTUNE_CONFIG[t].active, t);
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
