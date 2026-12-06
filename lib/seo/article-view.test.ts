import { test } from "node:test";
import assert from "node:assert/strict";
import type { QuestionEntry } from "./questions.ts";
import {
  HUB_SPREADS,
  articleBadge,
  articleItem,
  articleProducts,
  articleThumb,
  articleTone,
  boardArticles,
  roomLabel,
  buildArticleJsonLd,
  hubFeed,
  nextArticles,
  nextProducts,
  roomArticles,
} from "./article-view.ts";
import { fortuneLinksForTag } from "./cross-links.ts";

const base: QuestionEntry = {
  title: "헤어진 사람한테 연락 올까",
  description: "헤어진 사람한테 연락이 올지, 타로로 흐름을 보는 법을 별콩이가 차근차근 알려 줄게.",
  tag: "reunion",
  opener: "헤어진 지 한 달인데 연락 올까?",
  answer: "지금 흐름은 멈춰 있는 쪽이야.",
  sections: [{ h: "보는 법", body: "상대 자리와 흐름 자리를 같이 봐." }],
  faq: [
    { q: "먼저 연락해도 돼?", a: "판에 따라 달라." },
    { q: "언제쯤 올까?", a: "범위로 답할게." },
  ],
  asks: ["걔도 나를 생각하고 있을까", "내가 먼저 연락해도 될까"],
  publishedAt: "2026-12-01",
};
const q = (over: Partial<QuestionEntry>): QuestionEntry => ({ ...base, ...over });

test("썸네일: 글 그림 → 방 배너 그림 → 방 아이콘", () => {
  assert.deepEqual(articleThumb(q({ image: "/byeolkong-tarot.png" })), { src: "/byeolkong-tarot.png", wide: false });
  assert.deepEqual(articleThumb(q({ tag: "reunion" })), { src: "/guide-hero-reunion.webp", wide: true });
  assert.deepEqual(articleThumb(q({ tag: "his-mind" })), { src: "/byeolkong-curious.png", wide: false });
  assert.deepEqual(articleThumb(q({ tag: "money" })), { src: "/icons/fortune/wealth_year.webp", wide: false });
});

test("알약: badge 먼저, 없으면 방 이름(목록 칩과 같은 말)", () => {
  assert.equal(articleBadge(q({ badge: "2027 신년" })), "2027 신년");
  assert.equal(articleBadge(q({})), "이별·재회");
});

test("상품: 글에 적은 것 먼저, 없으면 방의 사주 짝", () => {
  assert.deepEqual(articleProducts(q({ products: ["saju_2027"] })), ["saju_2027"]);
  assert.ok(articleProducts(q({})).length > 0);
});

test("글 한 줄: 주소·제목·알약·질문 미리보기", () => {
  const it = articleItem("a", q({ badge: "새 글" }));
  assert.equal(it.href, "/guide/q/a");
  assert.equal(it.badge, "새 글");
  assert.equal(it.preview, base.opener);
  assert.equal(it.thumb?.src, "/guide-hero-reunion.webp");
  assert.equal(it.date, "2026-12-01");
  // 목록 칩은 badge 가 아니라 방 이름 — 고민별로 보기 칸 이름과 같다(섞은 안 12-06)
  assert.equal(it.room, "이별·재회");
});

test("방 이름: 고민 칸 이름과 같은 말(제목 앞부분, '타로' 뗌)", () => {
  assert.equal(roomLabel("reunion"), "이별·재회");
  assert.equal(roomLabel("free-talk"), "마음 털어놓기");
  assert.equal(roomLabel("new-love"), "연애운·새 인연");
});

// 섞은 안(12-06): 읽을거리엔 글만 — 배열법은 '타로 길잡이' 구역에 따로 있으니 목록을 배열법으로 채우지 않는다
test("첫 화면: 글 0편이면 맨 위 카드도 목록도 없다", () => {
  const { featured, list } = hubFeed({}, "2026-12-06");
  assert.equal(featured, null);
  assert.deepEqual(list, []);
});

test("첫 화면: 글 1편이면 그 글이 맨 위, 목록은 비고 배열법으로 채우지 않는다", () => {
  const { featured, list } = hubFeed({ a: q({}) }, "2026-12-06");
  assert.equal(featured?.href, "/guide/q/a");
  assert.deepEqual(list, []);
});

test("첫 화면: 기한 남은 글이 맨 위, 기한 지난 글만 있으면 최신 글", () => {
  const all = {
    old: q({ publishedAt: "2026-11-01", featuredUntil: "2027-01-31" }),
    fresh: q({ publishedAt: "2026-12-05" }),
  };
  assert.equal(hubFeed(all, "2026-12-06").featured?.href, "/guide/q/old");
  assert.equal(hubFeed(all, "2027-02-01").featured?.href, "/guide/q/fresh");
});

test("첫 화면: 글이 많으면 맨 위 글을 뺀 최신 5편, 배열법 없음(나머지는 전체 글 게시판)", () => {
  const all = Object.fromEntries(
    Array.from({ length: 12 }, (_, i) => [`q${i}`, q({ publishedAt: `2026-11-${String(10 + i).padStart(2, "0")}` })]),
  );
  const { featured, list } = hubFeed(all, "2026-12-06");
  assert.equal(featured?.href, "/guide/q/q11");
  assert.equal(list.length, 5);
  assert.ok(!list.some((l) => l.href === featured?.href));
  assert.equal(list[0].href, "/guide/q/q10");
});

test("방 글 목록: 그 방 글만, 자기 글은 뺌", () => {
  const all = { a: q({}), b: q({ publishedAt: "2026-12-03" }), c: q({ tag: "some" }) };
  assert.deepEqual(roomArticles("reunion", all, "a").map((l) => l.href), ["/guide/q/b"]);
});

test("첫 화면 배열 부채: 대표 배열 순서", () => {
  // 1·2·3·5·7장 예시(운영자 12-06)
  assert.deepEqual(HUB_SPREADS, ["one_card", "two_card", "three_card", "relationship_5", "potential_7"]);
});

test("Article 구조화 데이터: 제목·날짜·절대 주소 그림, 꺾쇠 이스케이프", () => {
  const s = buildArticleJsonLd("a", q({ title: "</script><b>", image: "/byeolkong-tarot.png" }), "https://example.com");
  assert.doesNotMatch(s, /<\/script>/);
  const j = JSON.parse(s);
  assert.equal(j["@type"], "Article");
  assert.equal(j.headline, "</script><b>");
  assert.equal(j.datePublished, "2026-12-01");
  assert.equal(j.image, "https://example.com/byeolkong-tarot.png");
  assert.equal(j.mainEntityOfPage, "https://example.com/guide/q/a");
  assert.equal(j.publisher.name, "별콩톡");
});

test("분류 색: 방이 속한 묶음(연애·일과 돈·관계와 마음) — 글에 단 badge 와 상관없이", () => {
  assert.equal(articleTone(q({ badge: "2027 신년", tag: "new-love" })), "love");
  for (const tag of ["reunion", "new-love", "relationship-cooling", "contact-timing", "his-mind", "some"]) assert.equal(articleTone(q({ tag })), "love", tag);
  for (const tag of ["career", "money", "choice"]) assert.equal(articleTone(q({ tag })), "money", tag);
  for (const tag of ["work-people", "free-talk"]) assert.equal(articleTone(q({ tag })), "mind", tag);
  assert.equal(articleItem("a", q({})).tone, "love");
});

test("전체 글 게시판: 글만(배열법 없이) 최신순", () => {
  const all = { a: q({ publishedAt: "2026-11-01" }), b: q({ publishedAt: "2026-12-03" }) };
  assert.deepEqual(boardArticles(all).map((l) => l.href), ["/guide/q/b", "/guide/q/a"]);
  assert.deepEqual(boardArticles({}), []);
});

test("같이 보면 좋은 글: 자기 글·같은 방 글(위 '이 고민의 다른 글')은 빼고 최신 2편", () => {
  const all = {
    me: q({ tag: "reunion" }),
    same: q({ tag: "reunion", publishedAt: "2026-12-05" }),
    a: q({ tag: "career", publishedAt: "2026-12-02" }),
    b: q({ tag: "money", publishedAt: "2026-12-04" }),
    c: q({ tag: "some", publishedAt: "2026-11-01" }),
  };
  const out = nextArticles("me", all);
  assert.deepEqual(out.map((l) => l.href), ["/guide/q/b", "/guide/q/a"]);
  assert.equal(out[0].kind, "question");
  assert.equal(out[0].sub, roomLabel("money"));
  assert.deepEqual(nextArticles("me", { me: all.me }), []);
});

test("같이 보면 좋은 상품: 글에 적은 상품 먼저, 모자라면 방의 사주 짝으로, 겹치지 않게 2개", () => {
  const out = nextProducts(q({ tag: "reunion", products: ["saju_2027"] }));
  assert.equal(out.length, 2);
  assert.equal(out[0], "saju_2027");
  assert.notEqual(out[1], "saju_2027");
  const pair = fortuneLinksForTag("reunion").map((l) => l.fortuneType!);
  const dup = nextProducts(q({ tag: "reunion", products: pair }));
  assert.equal(new Set(dup).size, dup.length);
});
