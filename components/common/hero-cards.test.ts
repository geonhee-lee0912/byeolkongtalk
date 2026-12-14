import { test } from "node:test";
import assert from "node:assert/strict";
import { CARDS, resolveAudience, visibleCards, type Audience } from "./hero-cards.ts";

test("resolveAudience — 비로그인은 anon (이력 무관)", () => {
  assert.equal(resolveAudience(false, null), "anon");
  assert.equal(resolveAudience(false, true), "anon");
});

test("resolveAudience — 로그인+이력판정불가는 null(로딩 기본)", () => {
  assert.equal(resolveAudience(true, null), null);
});

test("resolveAudience — 로그인+이력0은 new, 이력있으면 returning", () => {
  assert.equal(resolveAudience(true, false), "new");
  assert.equal(resolveAudience(true, true), "returning");
});

test("visibleCards(null) — 로딩 중엔 전체", () => {
  assert.equal(visibleCards(null, new Date("2026-06-15T00:00:00Z")).length, CARDS.length);
});

// 2026-11-21 우리 사이·연애 시뮬 서비스 종료로 "sim" 카드를 뺐다 — 발견 3장 → 2장, 전체 5장 → 4장.
test("visibleCards(anon) — charge·survey 숨김, 발견 2장(intro 첫)", () => {
  const ids = visibleCards("anon", new Date("2026-06-15T00:00:00Z")).map((c) => c.id);
  assert.deepEqual(ids, ["intro", "gonghap"]);
});

test("visibleCards(new) — 전체 4장", () => {
  assert.equal(visibleCards("new", new Date("2026-06-15T00:00:00Z")).length, 4);
});

test("visibleCards(returning) — intro 숨김", () => {
  const ids = visibleCards("returning", new Date("2026-06-15T00:00:00Z")).map((c) => c.id);
  assert.deepEqual(ids, ["charge", "gonghap", "survey"]);
});

test("종료한 서비스(우리 사이·연애 시뮬)로 가는 카드가 없다", () => {
  for (const c of CARDS) assert.ok(!c.href.startsWith("/relationship"), `${c.id} → ${c.href}`);
});

test("seasonal_banner_first_in_dec_jan", () => {
  const dec = new Date("2026-12-15T00:00:00Z");
  const expected = {
    id: "year_saju",
    title: "2027년, 나 어떻게 될까",
    desc: "사주로 미리 보는 내 한 해",
    cta: "미리 보기",
    href: "/fortune?chip=year",
    img: "/fortune/card/saju_2027.webp",
  };
  for (const a of ["anon", "new", "returning", null] as (Audience | null)[]) {
    const first = visibleCards(a, dec)[0];
    const { audiences, ...rest } = first;
    assert.deepEqual(rest, expected, String(a));
    assert.ok(audiences.length === 3);
  }
  assert.ok(visibleCards("anon", new Date("2027-01-10T00:00:00Z"))[0].id === "year_saju");
  const feb = new Date("2027-02-15T00:00:00Z");
  assert.ok(!visibleCards("anon", feb).some((c) => c.id === "year_saju"));
  // 그림(saju_2027)과 글이 2027년 판이라 다음 해 12·1월엔 다시 서지 않는다
  for (const later of ["2027-12-15T00:00:00Z", "2028-01-10T00:00:00Z"]) {
    assert.ok(!visibleCards("anon", new Date(later)).some((c) => c.id === "year_saju"), later);
  }
  assert.deepEqual(visibleCards("anon", dec).slice(1).map((c) => c.id), ["intro", "gonghap"]);
  assert.deepEqual(visibleCards("returning", dec).slice(1).map((c) => c.id), ["charge", "gonghap", "survey"]);
});

test("visibleCards — 날짜가 아직 없으면(마운트 전) 계절 장 없이", () => {
  assert.deepEqual(visibleCards("anon", null).map((c) => c.id), ["intro", "gonghap"]);
});
