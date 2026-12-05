import { test } from "node:test";
import assert from "node:assert/strict";
import { buildHubGroups, nextForDailyCard, nextForSpread, questionsForSpread } from "./guide-links.ts";
import type { QuestionEntry } from "./questions.ts";

const base: QuestionEntry = {
  title: "t", tag: "reunion", opener: "o", answer: "a",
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

test("첫 화면 묶음: 테마 순서 그대로, 각 고민 아래 그 고민의 글 최신순", () => {
  const all = { a: q("A", "2026-12-01"), b: q("B", "2026-12-04"), m: q("M", "2026-12-02", "his-mind") };
  const groups = buildHubGroups(THEMES, all);
  assert.deepEqual(groups.map((g) => g.slug), ["reunion", "his-mind", "contact-timing", "career", "free-talk"]);
  assert.equal(groups[0].title, "재회 타로");
  assert.equal(groups[0].sub, "다시 이어질 흐름");
  assert.deepEqual(groups[0].questions.map((l) => l.href), ["/guide/q/b", "/guide/q/a"]);
  assert.deepEqual(groups[2].questions, []);
});

test("오늘의 카드 2×2: 최신 고민 글 2개, 모자라면 테마로 4칸 채움", () => {
  const none = nextForDailyCard({}, THEMES);
  assert.deepEqual(none.map((l) => l.href), ["/guide/themes/reunion", "/guide/themes/his-mind", "/guide/themes/contact-timing", "/guide/themes/career"]);
  const all = { a: q("A", "2026-12-01"), b: q("B", "2026-12-04"), c: q("C", "2026-12-03") };
  const some = nextForDailyCard(all, THEMES);
  assert.deepEqual(some.map((l) => l.href), ["/guide/q/b", "/guide/q/c", "/guide/themes/reunion", "/guide/themes/his-mind"]);
});
