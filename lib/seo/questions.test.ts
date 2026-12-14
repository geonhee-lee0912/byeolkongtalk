import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { QUESTIONS, validateQuestion, type QuestionEntry } from "./questions.ts";

// 분량 기준(운영자 12-06): 절 5~7개 · 본문(절 글+팁) 2,000자 이상 · 자주 묻는 질문 4개 이상
const body = "상대 자리와 흐름 자리를 같이 봐. 카드 한 장보다 두 장이 놓인 사이를 읽는 게 먼저야. ".repeat(9);
const sec = (i: number) => ({ h: `카드로는 이렇게 봐 ${i}`, body });
const ok: QuestionEntry = {
  title: "헤어진 사람한테 연락 올까",
  description: "헤어진 사람한테 연락이 올지, 타로로 흐름을 보는 법을 별콩이가 차근차근 알려 줄게.",
  tag: "reunion",
  opener: "헤어진 지 한 달인데 연락 올까?",
  answer: "지금 흐름은 닫혀 있다기보다 멈춰 있는 쪽이야.",
  sections: [1, 2, 3, 4, 5].map(sec),
  faq: [
    { q: "먼저 연락해도 돼?", a: "판에 따라 달라." },
    { q: "언제쯤 올까?", a: "범위로 답할게." },
    { q: "카드가 무거우면?", a: "조심히 챙기라는 신호야." },
    { q: "몇 번 봐도 돼?", a: "마음이 달라졌을 때 다시 봐." },
  ],
  asks: ["걔도 나를 생각하고 있을까", "내가 먼저 연락해도 될까"],
  cards: ["the-lovers"],
  publishedAt: "2026-12-05",
};

test("정상 항목은 오류가 없다", () => {
  assert.deepEqual(validateQuestion("ex-contact", ok), []);
});

test("슬러그는 ASCII 케밥이어야 한다", () => {
  assert.ok(validateQuestion("헤어진-남친", ok).length >= 1);
});

test("tag 는 있는 방이어야 한다 — 상담 태그 방과 금전운 방", () => {
  assert.ok(validateQuestion("a", { ...ok, tag: "nope" }).some((e) => e.includes("tag")));
  assert.deepEqual(validateQuestion("a", { ...ok, tag: "money" }), []);
});

test("featuredUntil 은 있으면 실제 있는 날짜여야 한다", () => {
  assert.deepEqual(validateQuestion("a", { ...ok, featuredUntil: "2027-01-31" }), []);
  assert.ok(validateQuestion("a", { ...ok, featuredUntil: "2027-02-30" }).some((e) => e.includes("featuredUntil")));
});

test("분량: 절 5~7개, 본문(절 글+팁) 2,000자 이상, 자주 묻는 질문 4개 이상(운영자 12-06 '더 길게')", () => {
  const has = (e: QuestionEntry, k: string) => validateQuestion("a", e).some((m) => m.includes(k));
  assert.ok(has({ ...ok, sections: [1, 2, 3, 4].map(sec) }, "sections"));
  assert.ok(has({ ...ok, sections: [1, 2, 3, 4, 5, 6, 7, 8].map(sec) }, "sections"));
  assert.deepEqual(validateQuestion("a", { ...ok, sections: [1, 2, 3, 4, 5, 6, 7].map(sec) }), []);
  assert.ok(has({ ...ok, sections: [1, 2, 3, 4, 5].map((i) => ({ h: `${i}`, body: "짧아." })) }, "본문"));
  assert.ok(has({ ...ok, faq: ok.faq.slice(0, 3) }, "faq"));
});

test("publishedAt 은 YYYY-MM-DD", () => {
  assert.ok(validateQuestion("a", { ...ok, publishedAt: "2026/12/05" }).length >= 1);
});

test("금지 표현은 어느 칸이든 잡는다", () => {
  assert.ok(validateQuestion("a", { ...ok, answer: "100% 연락 와" }).some((e) => e.includes("금지 표현")));
  assert.ok(validateQuestion("a", { ...ok, asks: ["부적 써도 돼?", "x"] }).some((e) => e.includes("금지 표현")));
});

test("cards 는 실제 카드 슬러그여야 한다", () => {
  assert.ok(validateQuestion("a", { ...ok, cards: ["no-such-card"] }).some((e) => e.includes("cards")));
});

test("opener 는 비면 안 되고 asks 는 2~4개", () => {
  assert.ok(validateQuestion("a", { ...ok, opener: " " }).some((e) => e.includes("opener")));
  assert.ok(validateQuestion("a", { ...ok, asks: ["하나"] }).some((e) => e.includes("asks")));
  assert.ok(validateQuestion("a", { ...ok, asks: ["1", "2", "3", "4", "5"] }).some((e) => e.includes("asks")));
});

test("계약: 공개된 고민 글은 전부 검증을 통과한다", () => {
  for (const [slug, e] of Object.entries(QUESTIONS)) {
    assert.deepEqual(validateQuestion(slug, e), [], `글 ${slug}`);
  }
});

test("publishedAt 은 실제 있는 날짜 — 2026-12-32 는 sitemap 전체를 깨뜨린다(toISOString RangeError)", () => {
  assert.ok(validateQuestion("a", { ...ok, publishedAt: "2026-12-32" }).some((e) => e.includes("publishedAt")));
  assert.ok(validateQuestion("a", { ...ok, publishedAt: "2026-02-30" }).some((e) => e.includes("publishedAt")));
});

test("asks 문장은 10자 이상 — /concern 최소 글자(10)보다 짧으면 '다음'이 꺼진 채 도착한다", () => {
  assert.ok(validateQuestion("a", { ...ok, asks: ["걔도 나 생각할까", "내가 먼저 연락해도 될까"] }).some((e) => e.includes("asks[0]")));
});

test("description 은 40~160자 검색 설명문", () => {
  const { description: _d, ...noDesc } = ok;
  assert.ok(validateQuestion("a", noDesc as QuestionEntry).some((e) => e.includes("description")));
  assert.ok(validateQuestion("a", { ...ok, description: "가".repeat(39) }).some((e) => e.includes("description")));
  assert.ok(validateQuestion("a", { ...ok, description: "가".repeat(161) }).some((e) => e.includes("description")));
});

test("badge 는 있으면 1~10자", () => {
  assert.ok(validateQuestion("a", { ...ok, badge: "" }).some((e) => e.includes("badge")));
  assert.ok(validateQuestion("a", { ...ok, badge: "가".repeat(11) }).some((e) => e.includes("badge")));
  assert.deepEqual(validateQuestion("a", { ...ok, badge: "2027 신년" }), []);
});

test("image 는 / 로 시작하는 webp·png", () => {
  assert.ok(validateQuestion("a", { ...ok, image: "guide.webp" }).some((e) => e.includes("image")));
  assert.ok(validateQuestion("a", { ...ok, image: "/a.gif" }).some((e) => e.includes("image")));
  assert.deepEqual(validateQuestion("a", { ...ok, image: "/byeolkong-tarot.png" }), []);
});

test("products 는 판매 중이고 검색에 열린 사주 1~2개", () => {
  assert.ok(validateQuestion("a", { ...ok, products: ["nope" as never] }).some((e) => e.includes("products")));
  assert.ok(validateQuestion("a", { ...ok, products: ["tarot_daily"] }).some((e) => e.includes("products")));
  assert.ok(validateQuestion("a", { ...ok, products: ["saju_2027", "love_self", "marriage"] }).some((e) => e.includes("products")));
  assert.deepEqual(validateQuestion("a", { ...ok, products: ["saju_2027"] }), []);
});

test("절 tip 은 있으면 비지 않는다", () => {
  assert.ok(validateQuestion("a", { ...ok, sections: [{ ...ok.sections[0], tip: " " }] }).some((e) => e.includes("tip")));
});

test("실제 글의 image 는 public 아래 파일이 있다", () => {
  for (const [slug, e] of Object.entries(QUESTIONS)) {
    if (e.image) assert.ok(existsSync(`public${e.image}`), `${slug}: public${e.image} 없음`);
  }
});

test("글 상품(운영자 12-06): 신년 글은 연애 흐름 먼저, 채팅 타로 글은 연애 사주 둘", () => {
  const all = QUESTIONS as Record<string, { products?: string[] }>;
  assert.deepEqual(all["2027-new-year-tarot"].products, ["love_year", "saju_2027"]);
  assert.deepEqual(all["chat-tarot"].products, ["love_self", "love_year"]);
});
