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

test("연애 방은 방마다 가이드 전용 짝(운영자 12-06) — 결과 화면 크로스셀 표와 따로", () => {
  const hrefs = (slug: string) => TAG_FORTUNE[slug];
  assert.deepEqual(hrefs("his-mind"), ["/fortune/compat", "/fortune/love_self"]);
  assert.deepEqual(hrefs("reunion"), ["/fortune/love_year", "/fortune/compat"]);
  assert.deepEqual(hrefs("contact-timing"), ["/fortune/love_year", "/fortune/love_self"]);
  assert.deepEqual(hrefs("some"), ["/fortune/compat", "/fortune/love_year"]);
  assert.deepEqual(hrefs("relationship-cooling"), ["/fortune/compat", "/fortune/marriage"]);
  assert.deepEqual(hrefs("new-love"), ["/fortune/love_year", "/fortune/marriage"]);
  assert.deepEqual(hrefs("free-talk"), ["/fortune/nature_self", "/fortune/user_manual"]);
});

test("진로·선택·사람 관계는 그대로 결과 화면 크로스셀 규칙에서 나온다", () => {
  assert.deepEqual(TAG_FORTUNE["career"], ["/fortune/career_timing", "/fortune/talent_path"]);
  assert.deepEqual(TAG_FORTUNE["choice"], ["/fortune/talent_path", "/fortune/career_timing"]);
  assert.deepEqual(TAG_FORTUNE["work-people"], ["/fortune/compat-social", "/fortune/user_manual"]);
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
