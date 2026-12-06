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
    assert.doesNotMatch(read(f), /bg-night-card|bg-gold\b|linear-gradient|radial-gradient|btn-primary/, f);
  }
});

test("FAQ 는 접는 칸이고 답은 HTML 에 그대로", () => {
  const s = read("components/seo/FaqList.tsx");
  assert.match(s, /<details/);
  assert.match(s, /<summary/);
});

test("글 목록·맨 위 글은 next/image 로 그림을 그린다", () => {
  for (const p of ["ArticleList", "FeaturedArticle"]) assert.match(read(`components/seo/${p}.tsx`), /from "next\/image"/, p);
});

test("가이드 첫 화면: 글이 주인공(맨 위 글·새로 올라온 글), 고민은 알약 줄", () => {
  const s = read("app/(content)/guide/page.tsx");
  for (const k of ["hubFeed", "roomPills", "<ArticleList", "<FeaturedArticle", "새로 올라온 글", "고민 골라 읽기", "HUB_SPREADS"]) assert.ok(s.includes(k), k);
  assert.doesNotMatch(s, /buildHubGroups/);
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
