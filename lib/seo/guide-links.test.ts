import { test } from "node:test";
import assert from "node:assert/strict";
import { nextForDailyCard, nextForSpread, questionsForSpread, spreadCtaCopy } from "./guide-links.ts";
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
  // 글 목록 모양으로 그린다 — 방 이름·분류 색·질문 미리보기까지(운영자 12-06 ③A)
  const [first] = questionsForSpread("reunion_5", all);
  assert.equal(first.room, "이별·재회");
  assert.equal(first.tone, "love");
  assert.equal(first.title, "B");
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

test("오늘의 카드 2×2: 최신 고민 글 2개, 모자라면 테마로 4칸 채움", () => {
  // 방 순서(ROOM_ORDER)대로 채운다
  const none = nextForDailyCard({}, THEMES);
  assert.deepEqual(none.map((l) => l.href), ["/guide/themes/reunion", "/guide/themes/new-love", "/guide/themes/contact-timing", "/guide/themes/his-mind"]);
  const all = { a: q("A", "2026-12-01"), b: q("B", "2026-12-04"), c: q("C", "2026-12-03") };
  const some = nextForDailyCard(all, THEMES);
  assert.deepEqual(some.map((l) => l.href), ["/guide/q/b", "/guide/q/c", "/guide/themes/reunion", "/guide/themes/new-love"]);
});

// 같이 보기 줄(운영자 12-06 '화면에 다 적용'): 글은 글 상세와 같이 방 그림·방 이름, 딱지와 같은 말은 작은 글자로 되풀이하지 않는다
test("같이 보기 칸: 글은 방 그림·방 이름, 고민 모음·오늘의 카드는 딱지와 겹치는 작은 글자 없음", () => {
  const out = nextForDailyCard({ a: q("A", "2026-12-01", "money") }, THEMES);
  assert.equal(out[0].sub, "금전운");
  assert.equal(out[0].iconSrc, "/icons/fortune/wealth_year.webp");
  assert.equal(out[1].kind, "theme");
  assert.equal(out[1].sub, undefined);
  assert.ok(nextForSpread("three_card", THEMES, {}).every((l) => l.kind === "fortune" || l.sub === undefined || l.kind === "spread"));
});

test("spreadCtaCopy: 고르기에 없는 배열은 일반 문구, 있는 배열은 배열 문구", () => {
  for (const t of ["healing_6", "chakra_7"] as const) {
    assert.deepEqual(spreadCtaCopy(t), { label: "고민 털어놓기", sub: "별콩이가 고민에 맞는 배열로 같이 봐 줄게" }, t);
  }
  assert.deepEqual(spreadCtaCopy("three_card"), {
    label: "이 스프레드로 상담 받기",
    sub: "별콩이가 이 배열로 같이 봐 줄게",
  });
});
