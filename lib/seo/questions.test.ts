import { test } from "node:test";
import assert from "node:assert/strict";
import { QUESTIONS, validateQuestion, type QuestionEntry } from "./questions.ts";

const ok: QuestionEntry = {
  title: "헤어진 사람한테 연락 올까",
  tag: "reunion",
  opener: "헤어진 지 한 달인데 연락 올까?",
  answer: "지금 흐름은 닫혀 있다기보다 멈춰 있는 쪽이야.",
  sections: [{ h: "카드로는 이렇게 봐", body: "상대 자리와 흐름 자리를 같이 봐." }],
  faq: [
    { q: "먼저 연락해도 돼?", a: "판에 따라 달라." },
    { q: "언제쯤 올까?", a: "범위로 답할게." },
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

test("faq 는 2개 이상", () => {
  assert.ok(validateQuestion("a", { ...ok, faq: [ok.faq[0]] }).length >= 1);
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
