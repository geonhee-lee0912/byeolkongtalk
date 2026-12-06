import { test } from "node:test";
import assert from "node:assert/strict";
import { relatedForQuestion } from "./related.ts";
import type { QuestionEntry } from "./questions.ts";

const base: QuestionEntry = {
  title: "t", description: "d", tag: "reunion", opener: "o", answer: "a",
  sections: [{ h: "h", body: "b" }], faq: [{ q: "q", a: "a" }, { q: "q2", a: "a2" }],
  asks: ["x", "y"], publishedAt: "2026-12-01",
};
const q = (title: string, publishedAt: string, tag = "reunion"): QuestionEntry => ({ ...base, title, publishedAt, tag });

test("같은 태그 다른 글 최신순 3개, 자기 자신은 빠진다", () => {
  const all = {
    me: q("나", "2026-12-05"),
    a: q("A", "2026-12-01"), b: q("B", "2026-12-04"), c: q("C", "2026-12-03"), d: q("D", "2026-12-02"),
    other: q("다른 태그", "2026-12-06", "career"),
  };
  const out = relatedForQuestion("me", all.me, all, {}, {}).filter((l) => l.kind === "question");
  assert.deepEqual(out.map((l) => l.href), ["/guide/q/b", "/guide/q/c", "/guide/q/d"]);
});

test("공개된 카드만", () => {
  const e = { ...base, cards: ["the-lovers", "the-tower"] };
  const out = relatedForQuestion("me", e, { me: e }, { "the-lovers": {} }, {}).filter((l) => l.kind === "card");
  assert.deepEqual(out.map((l) => l.href), ["/guide/tarot-cards/the-lovers"]);
  assert.equal(out[0].label, "연인 카드 뜻");
});

test("공개된 스프레드만, 최대 2개", () => {
  const none = relatedForQuestion("me", base, { me: base }, {}, {}).filter((l) => l.kind === "spread");
  assert.equal(none.length, 0);
  const pub = { reunion_5: {}, reunion_deep_7: {}, three_card: {}, one_card: {}, two_card: {} };
  const some = relatedForQuestion("me", base, { me: base }, {}, pub).filter((l) => l.kind === "spread");
  assert.ok(some.length >= 1 && some.length <= 2);
  for (const l of some) assert.match(l.href, /^\/guide\/spreads\/[a-z0-9-]+$/);
  assert.equal(some[0].href, "/guide/spreads/reunion-5");
});
