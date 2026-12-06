import { test } from "node:test";
import assert from "node:assert/strict";
import { TAG_FORTUNE, fortuneLink, fortuneLinkAt, fortuneLinksForTag, DAILY_CARD_LINK } from "./cross-links.ts";
import { indexableFortunePaths } from "./indexable.ts";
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
      assert.ok(indexableFortunePaths().includes(l.href), `${tag} → ${l.href}`);
      assert.equal(l.kind, "fortune");
      assert.ok(l.label.length > 0);
    }
});

test("무료 오늘의 카드 링크", () => {
  assert.deepEqual(DAILY_CARD_LINK, { href: "/free/daily-card", label: "오늘의 카드", kind: "free" });
});

test("짝은 기존 크로스셀 규칙에서 나온다 — 재회는 내 연애 사주부터", () => {
  assert.equal(TAG_FORTUNE["reunion"][0], "/fortune/love_self");
  assert.equal(TAG_FORTUNE["career"][0], "/fortune/career_timing");
  assert.equal(TAG_FORTUNE["work-people"][0], "/fortune/compat-social");
});

test("상품 하나 → 같이 보면 좋은 것 칸(사주 짝 링크와 같은 모양)", () => {
  const l = fortuneLinkAt("saju_2027", new Date("2027-03-01T12:00:00+09:00"));
  assert.equal(l.kind, "fortune");
  assert.equal(l.sub, "사주");
  assert.equal(l.fortuneType, "saju_2027");
  assert.equal(l.href, "/fortune/saju_2027");
  assert.deepEqual(fortuneLinksForTag("reunion")[0], fortuneLink(fortuneLinksForTag("reunion")[0].fortuneType!));
});

test("연도별 판 상품 칸은 그때 파는 최신 판 이름 — 2026판 고정 이름이 남지 않는다", () => {
  const nov26 = new Date("2026-11-30T23:59:00+09:00");
  const dec26 = new Date("2026-12-01T00:00:00+09:00");
  const jan27 = new Date("2027-01-05T12:00:00+09:00");
  const dec27 = new Date("2027-12-01T00:00:00+09:00");
  assert.equal(fortuneLinkAt("love_year", nov26).label, "2026년 나의 연애 흐름");
  assert.equal(fortuneLinkAt("love_year", dec26).label, "2027년 나의 연애 흐름");
  assert.equal(fortuneLinkAt("love_year", dec26).href, "/fortune/love_year");
  assert.equal(fortuneLinkAt("wealth_year", jan27).label, "2027년 재물 흐름");
  assert.equal(fortuneLinkAt("career_timing", jan27).label, "2027년 취업·이직 타이밍");
  // 연간 사주 분석: 판마다 주소가 따로 — 이름과 주소가 같은 판을 가리킨다
  assert.deepEqual([fortuneLinkAt("saju_2027", jan27).label, fortuneLinkAt("saju_2027", jan27).href], ["2027년 사주 분석", "/fortune/saju_2027"]);
  assert.deepEqual([fortuneLinkAt("saju_2027", dec27).label, fortuneLinkAt("saju_2027", dec27).href], ["2028년 사주 분석", "/fortune/saju_2028"]);
  // 판이 없는 상품은 그대로
  assert.equal(fortuneLinkAt("love_self", jan27).href, "/fortune/love_self");
});
