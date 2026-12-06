import { test } from "node:test";
import assert from "node:assert/strict";
import { buildHubGroups, featuredQuestions, nextForDailyCard, nextForSpread, questionsForRoom, questionsForSpread } from "./guide-links.ts";
import type { QuestionEntry } from "./questions.ts";

const base: QuestionEntry = {
  title: "t", description: "d", tag: "reunion", opener: "o", answer: "a",
  sections: [{ h: "h", body: "b" }], faq: [{ q: "q", a: "a" }, { q: "q2", a: "a2" }],
  asks: ["x", "y"], publishedAt: "2026-12-01",
};
const q = (title: string, publishedAt: string, tag = "reunion"): QuestionEntry => ({ ...base, title, publishedAt, tag });
const THEMES = {
  reunion: { title: "재회 타로 — 다시 이어질 흐름" },
  "his-mind": { title: "짝사랑 타로 — 걔 속마음" },
  "contact-timing": { title: "연락운 타로 — 타이밍" },
  career: { title: "진로 타로 — 방향" },
  "free-talk": { title: "마음 털어놓기 — 괜찮아" },
  "new-love": { title: "연애운·새 인연 타로 — 언제" },
  money: { title: "금전운 타로 — 돈의 흐름" },
  choice: { title: "선택 타로 — 고를 때" },
};

test("배열법 → 그 배열을 쓰는 고민의 글만, 최신 3개", () => {
  const all = {
    a: q("A", "2026-12-01"), b: q("B", "2026-12-04"), c: q("C", "2026-12-03"), d: q("D", "2026-12-02"),
    mind: q("속마음", "2026-12-05", "his-mind"),
  };
  // reunion_5 는 재회 고민에만 있다
  assert.deepEqual(questionsForSpread("reunion_5", all).map((l) => l.href), ["/guide/q/b", "/guide/q/c", "/guide/q/d"]);
  // three_card 는 모든 고민에 있으니 전체에서 최신 3
  assert.deepEqual(questionsForSpread("three_card", all).map((l) => l.href), ["/guide/q/mind", "/guide/q/b", "/guide/q/c"]);
  assert.deepEqual(questionsForSpread("reunion_5", {}), []);
});

test("배열법 2×2 = 고민 테마 · 같은 고민의 다른 배열 · 사주 · 오늘의 카드", () => {
  const pub = { reunion_5: {}, reunion_deep_7: {}, three_card: {} };
  const out = nextForSpread("reunion_5", THEMES, pub);
  assert.deepEqual(out.map((l) => l.kind), ["theme", "spread", "fortune", "free"]);
  assert.equal(out[0].href, "/guide/themes/reunion");
  assert.equal(out[0].label, "재회 타로");
  assert.equal(out[1].href, "/guide/spreads/reunion-deep-7");
  assert.equal(out[3].href, "/free/daily-card");
});

test("다른 전용 배열이 공개 안 됐으면 공용 배열로, 자기 자신은 안 고른다", () => {
  const out = nextForSpread("reunion_5", THEMES, { reunion_5: {}, three_card: {} });
  assert.equal(out[1].href, "/guide/spreads/three-card");
  const only = nextForSpread("reunion_5", THEMES, { reunion_5: {} });
  assert.deepEqual(only.map((l) => l.kind), ["theme", "fortune", "free"]);
});

test("첫 화면 묶음: 방 순서대로 큰 카드, 각 방 글은 최신 3편 + 남은 수, 칩 방은 따로", () => {
  const all = {
    a: q("A", "2026-12-01"), b: q("B", "2026-12-04"), c: q("C", "2026-12-03"), d: q("D", "2026-12-02"),
    m: q("M", "2026-12-02", "his-mind"),
  };
  const { main, minor } = buildHubGroups(THEMES, all);
  // ROOM_ORDER 중 본문이 있는 방만, 그 순서대로
  assert.deepEqual(main.map((g) => g.slug), ["reunion", "new-love", "contact-timing", "his-mind", "career", "money"]);
  assert.equal(main[0].title, "재회 타로");
  assert.equal(main[0].sub, "다시 이어질 흐름");
  assert.deepEqual(main[0].questions.map((l) => l.href), ["/guide/q/b", "/guide/q/c", "/guide/q/d"]);
  assert.equal(main[0].moreCount, 1);
  assert.equal(main[1].moreCount, 0);
  assert.deepEqual(main[1].questions, []);
  assert.equal(main[5].iconSrc, "/icons/fortune/wealth_year.webp");
  assert.deepEqual(minor.map((g) => [g.slug, g.title]), [["choice", "선택 타로"], ["free-talk", "마음 털어놓기"]]);
});

test("방 페이지 글 목록: 그 방 글 전부 최신순", () => {
  const all = { a: q("A", "2026-12-01"), b: q("B", "2026-12-04"), m: q("M", "2026-12-05", "his-mind") };
  assert.deepEqual(questionsForRoom("reunion", all).map((l) => l.href), ["/guide/q/b", "/guide/q/a"]);
  assert.deepEqual(questionsForRoom("money", all), []);
});

test("지금 많이 찾는: 기한이 오늘 이후인 글만, 최신순", () => {
  const all = {
    old: { ...q("지난", "2026-12-01"), featuredUntil: "2026-12-31" },
    now: { ...q("지금", "2026-12-03"), featuredUntil: "2027-01-31" },
    plain: q("보통", "2026-12-04"),
  };
  assert.deepEqual(featuredQuestions(all, "2026-12-10").map((l) => l.href), ["/guide/q/now", "/guide/q/old"]);
  assert.deepEqual(featuredQuestions(all, "2027-01-01").map((l) => l.href), ["/guide/q/now"]);
  assert.deepEqual(featuredQuestions(all, "2027-02-01"), []);
});

test("오늘의 카드 2×2: 최신 고민 글 2개, 모자라면 테마로 4칸 채움", () => {
  // 방 순서(ROOM_ORDER)대로 채운다
  const none = nextForDailyCard({}, THEMES);
  assert.deepEqual(none.map((l) => l.href), ["/guide/themes/reunion", "/guide/themes/new-love", "/guide/themes/contact-timing", "/guide/themes/his-mind"]);
  const all = { a: q("A", "2026-12-01"), b: q("B", "2026-12-04"), c: q("C", "2026-12-03") };
  const some = nextForDailyCard(all, THEMES);
  assert.deepEqual(some.map((l) => l.href), ["/guide/q/b", "/guide/q/c", "/guide/themes/reunion", "/guide/themes/new-love"]);
});
