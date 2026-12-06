// 가이드 잡지형 화면(12-06) — 조각·페이지 파일을 읽어 정해진 부품과 11-22 디자인 규칙을 지키는지 본다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

// 상품 카드 조각(ProductCards)은 같이 보기 줄로 바꾸며 없앴다(운영자 12-06 ②A)
const PARTS = ["ArticleList", "FeaturedArticle", "FaqList", "SpreadBacks"];
const read = (f: string) => readFileSync(f, "utf8");

test("잡지형 조각 4개가 있고, 밝은 읽을거리 규칙(밤 카드·금색 버튼·그라데이션·주 버튼 없음)을 지킨다", () => {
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
  // 특집 이름도 알약 대신 점 + 글자(운영자 12-06 '화면에 다 적용')
  assert.doesNotMatch(s, /rounded-full bg-accent/);
  assert.match(s, /rounded-full bg-current/);
});

test("글 목록은 그림 없이 글자만, 분류는 보라 글자, 글은 자르지 않는다(운영자 12-06)", () => {
  const s = read("components/seo/ArticleList.tsx");
  assert.doesNotMatch(s, /next\/image|SpreadBacks|line-clamp/);
  // 질문은 한 줄, 좁으면 말줄임 · 날짜는 오른쪽(운영자 12-06 5차)
  assert.match(s, /truncate[^"]*">\{it\.preview\}/);
  assert.match(s, /justify-between/);
  // 분류 표시는 글 머리와 같은 점 + 색 글자(운영자 12-06 '화면에 다 적용') — 배경 알약 없음
  assert.match(s, /TONE_TEXT\[it\.tone\]/);
  assert.match(s, /rounded-full bg-current/);
  assert.doesNotMatch(read("lib/seo/article-view.ts"), /TONE_CHIP/);
  // 칩 글자는 방 이름(고민 칸과 같은 말) — 특집 이름(badge)은 목록에 안 쓴다, 목록엔 글만이라 배열법 칩도 없다(섞은 안 12-06)
  assert.match(s, /\{it\.room\}/);
  assert.doesNotMatch(s, /special|spread|it\.badge/);
  assert.doesNotMatch(read("lib/seo/article-view.ts"), /special: "|spread: "/);
  assert.doesNotMatch(s, /border-lilac-mid/);
  // 올린 날(운영자 12-06) — 글 줄에만
  assert.match(s, /it\.date &&/);
});

test("가이드 첫 화면: 글이 주인공(맨 위 글·새로 올라온 글), 고민 방 칸은 없다", () => {
  const s = read("app/(content)/guide/page.tsx");
  for (const k of ["hubFeed", "<ArticleList", "<FeaturedArticle", "새로 올라온 글", "HUB_SPREADS"]) assert.ok(s.includes(k), k);
  // 섞은 안(12-06): 두 구역 — 읽을거리(맨 위 글·새 글) / 타로 길잡이(별마루 먼저, 그다음 배열법 — 운영자 12-06)
  // 타로톡 소개 칸(운영자 12-06)은 타로 길잡이 맨 앞
  const order = ["읽을거리", "지금 많이 찾는", "새로 올라온 글", "타로 길잡이", "별콩이랑 타로 보기", "매일 무료로 보기", "배열법으로 보기"];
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
  for (const k of ["roomArticles", "<ArticleList", "<GuideNext", "<FaqList", "<GuideCta", "line-clamp-3", "이 고민과 이어지는 것"]) assert.ok(s.includes(k), k);
  assert.equal(s.match(/<GuideCta/g)?.length, 1);
});

// 운영자 12-06 ①A ②A ③A — 고민 방 그림 띠 없음 · 상품은 같이 보기 줄 · 배열법 페이지 고민 칸은 글 목록
test("고민 방: 맨 위 그림 띠 없음(글 상세처럼 경로 다음 바로 제목), 상품은 같이 보기 줄", () => {
  const s = read("app/(content)/guide/themes/[tag]/page.tsx");
  assert.doesNotMatch(s, /TAG_HERO|HERO_EDGE|<Image/);
  assert.doesNotMatch(s, /ProductCards/);
  assert.ok(!existsSync("components/seo/ProductCards.tsx"));
  assert.match(s, /<GuideNext items=\{fortuneLinksForTag\(tag\)\} page="theme"/);
  assert.match(read("components/seo/GuideNext.tsx"), /page: "question" \| "card" \| "spread" \| "free" \| "theme"/);
});

test("배열법 페이지: '이 배열로 볼 수 있는 고민'은 글 목록(점·날짜·질문)", () => {
  const s = read("app/(content)/guide/spreads/[slug]/page.tsx");
  const block = s.slice(s.indexOf("이 배열로 볼 수 있는 고민"), s.indexOf("<GuideCta"));
  assert.match(block, /<ArticleList items=\{questions\} \/>/);
});

test("글 페이지: 검색 설명문·Article 구조화 데이터·중간 상품·접는 질문·이 고민의 다른 글, 상담 부품은 그대로", () => {
  const s = read("app/(content)/guide/q/[slug]/page.tsx");
  assert.match(s, /description: e\.description/);
  for (const k of ["buildArticleJsonLd", "buildQuestionJsonLd", "<FaqList", "roomArticles", "<ArticleList", "articleBadge", "<AskInline", "<StickyAsk", "<GuideNext", "<AskChips"]) assert.ok(s.includes(k), k);
  assert.doesNotMatch(s, /btn-primary/);
});

// 글 상세 다듬기(운영자 12-06) — 그림 띠 없음 · 경로 끝에 지금 글 · 알약은 목록 칩과 같은 색 · 첫 대화는 상자 · 상품은 본문 뒤 · 같이 보면 좋은 것은 1×4, 무료 칸은 별마루
test("글 페이지: 그림 띠를 뺐다", () => {
  const s = read("app/(content)/guide/q/[slug]/page.tsx");
  assert.doesNotMatch(s, /그림 띠|TAG_HERO|HERO_EDGE|articleThumb/);
});

test("글 페이지: 경로 표시는 방 이름(roomLabel) 다음 '현재 글'(제목은 길어서 안 쓴다), aria-current", () => {
  const s = read("app/(content)/guide/q/[slug]/page.tsx");
  const nav = s.slice(s.indexOf("<Crumbs"), s.indexOf("/>", s.indexOf("<Crumbs")));
  assert.match(nav, /roomLabel\(e\.tag\)|label: roomName/);
  assert.match(nav, /current="현재 글"/);
  assert.doesNotMatch(nav, /e\.title/);
  assert.match(read("components/seo/Crumbs.tsx"), /aria-current="page"/);
  assert.doesNotMatch(s, /tagContent/);
});

test("글 페이지: 글쓴이·읽는 시간 줄과 목차를 뺐다(운영자 12-06)", () => {
  const s = read("app/(content)/guide/q/[slug]/page.tsx");
  assert.doesNotMatch(s, /분 읽기|readMinutes|aria-label="목차"|이 글에서|toc-end/);
});

test("글 페이지: 글 중간 팁은 상자 없이 '별콩이 팁' 머리말 + 본문과 같은 글자(운영자 12-06 C안, 얼굴 그림 없이)", () => {
  const s = read("app/(content)/guide/q/[slug]/page.tsx");
  const tip = s.slice(s.indexOf("{s.tip &&"), s.indexOf("{i === 0 && cards.length"));
  assert.match(tip, /별콩이 팁/);
  assert.match(tip, /<p className="text-12 font-bold text-accent">/);
  assert.doesNotMatch(tip, /card-night|card-inner|card\b|profile\.png|text-15|text-16/);
  // 팁 본문은 굵게(운영자 12-06) — 크기는 본문과 같고 굵기만 다르다
  assert.match(tip, /<p className="mt-0\.5 font-bold">\{s\.tip\}<\/p>/);
});

test("글 페이지: 머리 표시는 배경 없는 점 + 색 글자(운영자 12-06 C안), 색은 목록 칩과 같은 묶음", () => {
  const s = read("app/(content)/guide/q/[slug]/page.tsx");
  assert.match(s, /TONE_TEXT\[articleTone\(e\)\]/);
  assert.doesNotMatch(s, /TONE_CHIP\[articleTone/);
  assert.match(s, /rounded-full bg-current/);
  const v = read("lib/seo/article-view.ts");
  for (const k of ["text-tone-love-text", "text-tone-money-text", "text-tone-mind-text"]) assert.ok(v.includes(k), k);
});

test("글 첫머리: 질문 머리글(B안) — 작은 머리말 + 본문 글꼴 질문 + 답 첫 문단, 아래 얇은 줄(운영자 12-06)", () => {
  const o = read("components/seo/GuideOpener.tsx");
  assert.match(o, /label = "이런 고민이라면"/);
  assert.match(o, /text-16 font-bold text-eye-purple/);
  assert.match(o, /border-b/);
  // 제목 글꼴·채팅 말풍선·상자를 쓰지 않는다
  assert.doesNotMatch(o, /font-display|profile\.png|bg-eye-purple|card/);
  // 카드 뜻 페이지는 고민이 아니라 질문
  assert.match(read("app/(content)/guide/tarot-cards/[slug]/page.tsx"), /<GuideOpener label="이런 질문이라면"/);
});

test("글 페이지: 상품은 따로 카드 없이 '같이 보면 좋은 것' 한 줄 안에(운영자 12-06)", () => {
  const s = read("app/(content)/guide/q/[slug]/page.tsx");
  assert.doesNotMatch(s, /InlineProduct|더 깊이 보고 싶다면/);
  assert.ok(!existsSync("components/seo/InlineProduct.tsx"));
  assert.match(s, /nextProducts\(e\)\.map\(fortuneLink\)/);
});

test("글 페이지: 같이 보면 좋은 것은 가로 카드 줄 — 다른 글 2 + 상품 2(운영자 12-06)", () => {
  const s = read("app/(content)/guide/q/[slug]/page.tsx");
  assert.match(s, /<GuideNext items=\{next\} page="question"/);
  assert.match(s, /nextArticles\(slug, QUESTIONS\)/);
  assert.match(s, /nextProducts\(e\)/);
  assert.doesNotMatch(s, /BYEOLMARU_LINK|DAILY_CARD_LINK/);
  const g = read("components/seo/GuideNext.tsx");
  assert.match(g, /card flex items-center gap-3/);
  // 모든 화면이 같은 가로 카드 줄 하나(운영자 12-06 '화면에 다 적용') — 2×2·한 줄 4칸은 없다
  assert.doesNotMatch(g, /grid-cols|layout/);
  for (const f of ["app/(content)/guide/spreads/[slug]/page.tsx", "app/(content)/guide/tarot-cards/[slug]/page.tsx", "app/(content)/free/daily-card/page.tsx"])
    assert.doesNotMatch(read(f), /<GuideNext[^>]*layout=/, f);
});

test("같이 보면 좋은 것: 고민 모음·무료 칸에도 딱지(운영자 12-06)", () => {
  const g = read("components/seo/GuideNext.tsx");
  assert.match(g, /theme: "고민 모음"/);
  assert.match(g, /free: "무료"/);
});

test("경로 표시: 글·배열법·카드 뜻·고민 방 모두 같은 부품, 끝은 굵게 aria-current(운영자 12-06)", () => {
  const c = read("components/seo/Crumbs.tsx");
  assert.match(c, /aria-label="경로"/);
  assert.match(c, /aria-current="page"[^>]*font-bold text-eye-purple/);
  for (const f of ["app/(content)/guide/q/[slug]/page.tsx", "app/(content)/guide/spreads/[slug]/page.tsx", "app/(content)/guide/tarot-cards/[slug]/page.tsx", "app/(content)/guide/themes/[tag]/page.tsx"])
    assert.match(read(f), /<Crumbs\s/, f);
  // 글·배열법·카드 뜻은 끝이 '현재 글'(제목은 길어서)
  for (const f of ["app/(content)/guide/q/[slug]/page.tsx", "app/(content)/guide/spreads/[slug]/page.tsx", "app/(content)/guide/tarot-cards/[slug]/page.tsx"])
    assert.match(read(f), /current="현재 글"/, f);
  // 전체 글 모음도 위에 돌아가는 길(운영자 12-06) — 가이드 첫 화면 › 타로 글 모음
  assert.match(read("app/(content)/guide/articles/page.tsx"), /<Crumbs items=\{\[\{ href: "\/guide", label: "별콩이의 타로 보는 법" \}\]\} current="타로 글 모음" \/>/);
});

test("카드 뜻 페이지: 목차 없음, 아래 띠는 첫머리 뒤부터(운영자 12-06 '화면에 다 적용')", () => {
  const s = read("app/(content)/guide/tarot-cards/[slug]/page.tsx");
  assert.doesNotMatch(s, /aria-label="목차"|toc-end/);
  assert.match(s, /<div id="opener-end" aria-hidden \/>/);
  assert.match(s, /afterId="opener-end"/);
});

test("같이 보면 좋은 것: 칸마다 상품/글 딱지, 상품은 가격(결과 화면과 같은 BadgePill)(운영자 12-06)", () => {
  const g = read("components/seo/GuideNext.tsx");
  // 상품은 사주/타로톡, 글은 어떤 글인지(운영자 12-06)
  for (const k of ['"사주 상품"', '"타로톡 상품"', '"고민 풀이 글"', '"배열법 설명 글"']) assert.ok(g.includes(k), k);
  assert.match(g, /\.base === "tarot"/);
  assert.match(g, /<BadgePill/);
  assert.match(g, /FORTUNE_CONFIG\[l\.fortuneType\]/);
  assert.match(g, /cost === 0 \? "무료" : `별 \$\{cost\}`/);
});

test("이어서 묻기: 고민 적기 화면과 같은 글자 수 제한·글자 수 표시", () => {
  const a = read("components/seo/AskInline.tsx");
  const max = (f: string) => Number(read(f).match(/const MAX_LEN = (\d+);/)?.[1]);
  assert.equal(max("components/seo/AskInline.tsx"), max("app/concern/page.tsx"));
  assert.match(a, /maxLength=\{MAX_LEN\}/);
  assert.match(a, /\{text\.length\} \/ \{MAX_LEN\}/);
});

test("글 페이지: 아래 한 줄에는 '이 고민의 다른 글'과 겹치는 글 링크를 넣지 않는다(배열법만)", () => {
  const s = read("app/(content)/guide/q/[slug]/page.tsx");
  assert.match(s, /related\.filter\(\(l\) => l\.kind === "spread"\)/);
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

// 타로톡 소개(운영자 12-06) — 검색 손님 전용 입구. 첫 화면 고민 버튼을 그대로 쓰고, 누르면 첫 화면과 같은 길(로그인 → 고민 적기)로 간다
test("타로톡 소개: 검색 제목·경로 표시·첫 화면과 같은 고민 버튼·진행 순서·FAQ", () => {
  const f = "app/(content)/guide/tarot-talk/page.tsx";
  assert.ok(existsSync(f), `${f} 없음`);
  const s = read(f);
  for (const k of ['path: "/guide/tarot-talk"', "AI 타로 상담", "<Crumbs", "<TarotTalkTopics", 'id="tarot-topics"', "이렇게 진행돼", "<FaqList", "buildQuestionJsonLd"]) assert.ok(s.includes(k), k);
  // 맨 아래 버튼은 새 길을 만들지 않고 위 고민 버튼으로 올려 준다
  assert.match(s, /href="#tarot-topics"/);
  // 맨 위 그림은 첫 화면 배너와 같은 크기(높이 200, 운영자 12-06)
  assert.match(s, /height: 200/);
  const t = read("components/seo/TarotTalkTopics.tsx");
  assert.match(t, /<TopicGrid/);
  assert.match(t, /beginConsultation\(/);
  // 첫 화면은 12-06 홈 1단계부터 칸을 나눈 HomeFeed 를 쓴다(스펙 2026-12-06-홈-1단계-2027년-고민 §4).
  // 고민 10개가 빠짐없이 같다는 건 lib/home/home-layout.test.ts 가 잠근다.
  assert.match(read("app/page.tsx"), /<HomeFeed/);
});

test("타로톡 소개: 가이드 첫 화면에서 잇고 사이트맵에 올린다(메뉴·첫 화면에선 잇지 않음)", () => {
  assert.match(read("app/(content)/guide/page.tsx"), /href="\/guide\/tarot-talk"/);
  assert.ok(read("app/sitemap.ts").includes("/guide/tarot-talk"));
  assert.doesNotMatch(read("app/page.tsx"), /\/guide\/tarot-talk/);
  assert.doesNotMatch(read("components/layout/BottomTab.tsx"), /\/guide\/tarot-talk/);
});
