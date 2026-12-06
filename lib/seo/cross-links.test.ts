import { test } from "node:test";
import assert from "node:assert/strict";
import { TAG_FORTUNE, fortuneLink, fortuneLinksForTag, DAILY_CARD_LINK } from "./cross-links.ts";
import { INDEXABLE_FORTUNE_PATHS } from "./indexable.ts";
import { SLUG_TO_TAG } from "./tags.ts";

test("10개 고민 태그(슬러그) 전부 사주 짝이 1~2개", () => {
  for (const tag of Object.keys(SLUG_TO_TAG)) {
    const v = TAG_FORTUNE[tag];
    assert.ok(v && v.length >= 1 && v.length <= 2, tag);
  }
});

test("사주 짝은 전부 검색에 열린 상품 페이지", () => {
  for (const tag of Object.keys(SLUG_TO_TAG))
    for (const l of fortuneLinksForTag(tag)) {
      assert.ok(INDEXABLE_FORTUNE_PATHS.includes(l.href), `${tag} → ${l.href}`);
      assert.equal(l.kind, "fortune");
      assert.ok(l.label.length > 0);
    }
});

test("무료 오늘의 카드 링크", () => {
  assert.deepEqual(DAILY_CARD_LINK, { href: "/free/daily-card", label: "오늘의 카드", kind: "free", sub: "무료" });
});

test("짝은 기존 크로스셀 규칙에서 나온다 — 재회는 내 연애 사주부터", () => {
  assert.equal(TAG_FORTUNE["reunion"][0], "/fortune/love_self");
  assert.equal(TAG_FORTUNE["career"][0], "/fortune/career_timing");
  assert.equal(TAG_FORTUNE["work-people"][0], "/fortune/compat-social");
});

test("상품 하나 → 같이 보면 좋은 것 칸(사주 짝 링크와 같은 모양)", () => {
  const l = fortuneLink("saju_2027");
  assert.equal(l.kind, "fortune");
  assert.equal(l.sub, "사주");
  assert.equal(l.fortuneType, "saju_2027");
  assert.equal(l.href, "/fortune/saju_2027");
  assert.deepEqual(fortuneLinksForTag("reunion")[0], fortuneLink(fortuneLinksForTag("reunion")[0].fortuneType!));
});
