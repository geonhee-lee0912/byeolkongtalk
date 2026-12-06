// 가이드 잡지형 화면(12-06) — 조각·페이지 파일을 읽어 정해진 부품과 11-22 디자인 규칙을 지키는지 본다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const PARTS = ["ArticleList", "FeaturedArticle", "ProductCards", "InlineProduct", "FaqList", "SpreadBacks"];
const read = (f: string) => readFileSync(f, "utf8");

test("잡지형 조각 6개가 있고, 밝은 읽을거리 규칙(밤 카드·금색 버튼·그라데이션·주 버튼 없음)을 지킨다", () => {
  for (const p of PARTS) {
    const f = `components/seo/${p}.tsx`;
    assert.ok(existsSync(f), `${f} 없음`);
    // 예외 하나: 맨 위 글 카드는 밤 카드(운영자 12-06 '다크로') — 묶음 9 '밝은 읽을거리엔 밤 카드 없음'의 유일한 예외
    if (p !== "FeaturedArticle") assert.doesNotMatch(read(f), /bg-night-card|card-night/, f);
    // bg-gold = 금색 버튼 바탕. 옅은 띠 바탕 bg-gold-wash 는 아니다
    assert.doesNotMatch(read(f), /bg-gold(?![\w-])|linear-gradient|radial-gradient|btn-primary/, f);
  }
});

test("FAQ 는 접는 칸이고 답은 HTML 에 그대로", () => {
  const s = read("components/seo/FaqList.tsx");
  assert.match(s, /<details/);
  assert.match(s, /<summary/);
});

test("맨 위 글은 그림을 그리고, 말풍선 없이 알약·제목·읽어 보기만(운영자 12-06)", () => {
  const s = read("components/seo/FeaturedArticle.tsx");
  assert.match(s, /from "next\/image"/);
  assert.doesNotMatch(s, /item\.preview/);
  assert.match(s, /card-night/);
  assert.doesNotMatch(s, /bg-lilac-soft/);
});

test("글 목록은 그림 없이 글자만, 분류는 보라 글자, 글은 자르지 않는다(운영자 12-06)", () => {
  const s = read("components/seo/ArticleList.tsx");
  assert.doesNotMatch(s, /next\/image|SpreadBacks|line-clamp/);
  // 질문은 한 줄, 좁으면 말줄임 · 날짜는 오른쪽(운영자 12-06 5차)
  assert.match(s, /truncate[^"]*">\{it\.preview\}/);
  assert.match(s, /justify-between/);
  // 분류 칩은 묶음별 채운 색(운영자 12-06 5차) — 테두리 없이
  assert.match(s, /CHIP\[it\.tone\]/);
  for (const t of ["love", "money", "mind"]) assert.match(s, new RegExp(`${t}: "bg-`), t);
  // 칩 글자는 방 이름(고민 칸과 같은 말) — 특집 이름(badge)은 목록에 안 쓴다, 목록엔 글만이라 배열법 칩도 없다(섞은 안 12-06)
  assert.match(s, /\{it\.room\}/);
  assert.doesNotMatch(s, /special|spread|it\.badge/);
  assert.doesNotMatch(s, /border-lilac-mid/);
  // 올린 날(운영자 12-06) — 글 줄에만
  assert.match(s, /it\.date &&/);
});

test("가이드 첫 화면: 글이 주인공(맨 위 글·새로 올라온 글), 고민 방 칸은 없다", () => {
  const s = read("app/(content)/guide/page.tsx");
  for (const k of ["hubFeed", "<ArticleList", "<FeaturedArticle", "새로 올라온 글", "HUB_SPREADS"]) assert.ok(s.includes(k), k);
  // 섞은 안(12-06): 두 구역 — 읽을거리(맨 위 글·새 글) / 타로 길잡이(별마루 먼저, 그다음 배열법 — 운영자 12-06)
  const order = ["읽을거리", "지금 많이 찾는", "새로 올라온 글", "타로 길잡이", "매일 무료로 보기", "배열법으로 보기"];
  const view = s.slice(s.indexOf("return ("), s.indexOf("function ZoneTitle")); // 화면 부분만 — 위쪽 주석의 낱말은 빼고
  for (let i = 1; i < order.length; i++) assert.ok(view.indexOf(order[i - 1]) >= 0 && view.indexOf(order[i - 1]) < view.indexOf(order[i]), `${order[i - 1]} → ${order[i]}`);
  // 고민별로 보기 칸은 뺐다(운영자 12-06) — 고민 방 페이지는 그대로, 검색·글 머리 경로로 들어간다
  assert.doesNotMatch(s, /roomPills|고민별로 보기|\/guide\/themes\//);
  // 별마루 띠는 흰 카드(운영자 12-06)
  assert.doesNotMatch(s, /bg-gold-wash/);
  assert.doesNotMatch(s, /buildHubGroups/);
  // 옆으로 넘기는 줄은 마우스(데스크톱)에선 휠로 못 넘긴다 — 마우스일 땐 여러 줄로 감싼다
  assert.equal(s.match(/overflow-x-auto/g)?.length, s.match(/pointer-fine:flex-wrap/g)?.length);
  // 무료 띠는 별마루로(운영자 12-06) — 로그인해야 보는 걸 띠에 적는다
  assert.match(s, /href="\/byeolmaru\/day"/);
  assert.match(s, /로그인하고 보러 가기/);
  assert.doesNotMatch(s, /\/free\/daily-card|무료 오늘의 카드/);
  // 이 화면의 주 버튼은 '뽑기' 하나
  assert.equal(s.match(/btn-primary/g)?.length, 1);
});

test("고민 방: 글 목록·이어지는 상품·접는 소개와 질문, 상담 권유는 GuideCta 하나", () => {
  const s = read("app/(content)/guide/themes/[tag]/page.tsx");
  for (const k of ["roomArticles", "<ArticleList", "<ProductCards", "<FaqList", "<GuideCta", "line-clamp-3", "이 고민과 이어지는 것"]) assert.ok(s.includes(k), k);
  assert.equal(s.match(/<GuideCta/g)?.length, 1);
});

test("글 페이지: 검색 설명문·Article 구조화 데이터·중간 상품·접는 질문·이 고민의 다른 글, 상담 부품은 그대로", () => {
  const s = read("app/(content)/guide/q/[slug]/page.tsx");
  assert.match(s, /description: e\.description/);
  for (const k of ["buildArticleJsonLd", "buildQuestionJsonLd", "<InlineProduct", "<FaqList", "roomArticles", "<ArticleList", "articleBadge", "<AskInline", "<StickyAsk", "<GuideNext", "<AskChips"]) assert.ok(s.includes(k), k);
  assert.doesNotMatch(s, /btn-primary/);
});

// 최종 검토 12-06 — 방 그림은 자르지 않는다(스펙 §5.5 · 운영자 11-22 '정비율로'), 아래 2×2 는 글 목록과 겹치지 않게 글 링크를 뺀다(스펙 §5.15)
test("글 페이지: 그림 띠는 방 그림을 자르지 않는다", () => {
  const s = read("app/(content)/guide/q/[slug]/page.tsx");
  const band = s.slice(s.indexOf("그림 띠"), s.indexOf("<GuideOpener"));
  assert.ok(band.length > 0, "그림 띠 블록");
  assert.doesNotMatch(band, /object-cover/);
  assert.match(band, /aspect-\[900\/672\]/);
});

test("글 페이지: 아래 2×2 에는 '이 고민의 다른 글'과 겹치는 글 링크를 넣지 않는다", () => {
  const s = read("app/(content)/guide/q/[slug]/page.tsx");
  assert.match(s, /l\.kind !== "card" && l\.kind !== "question"/);
});

test("전체 글 게시판: 글 목록·분류 거르기·더 보기, 첫 화면에서 '전체 글 보기'로 잇고 사이트맵에 올린다", () => {
  const page = read("app/(content)/guide/articles/page.tsx");
  for (const k of ["boardArticles", "<ArticleBoard", "contentMetadata", 'path: "/guide/articles"']) assert.ok(page.includes(k), k);
  const board = read("components/seo/ArticleBoard.tsx");
  for (const k of ["\"use client\"", "<ArticleList", "더 보기", "PAGE_SIZE = 30"]) assert.ok(board.includes(k), k);
  // 거르기 칩도 고민 이름으로(섞은 안 12-06) — 색 묶음 이름은 쓰지 않는다
  assert.match(board, /\.room/);
  assert.doesNotMatch(board, /TONE_LABEL/);
  const hub = read("app/(content)/guide/page.tsx");
  assert.match(hub, /href="\/guide\/articles"/);
  assert.ok(hub.includes("전체 글 보기"));
  assert.ok(read("app/sitemap.ts").includes("/guide/articles"));
});
