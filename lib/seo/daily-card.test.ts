import { test } from "node:test";
import assert from "node:assert/strict";
import { DAILY_CARD_GUIDE } from "./daily-card.ts";
import { buildQuestionJsonLd } from "./questions.ts";
import { findBannedPhrases } from "../content/banned-phrases.ts";

test("오늘의 카드 글: 읽는 법 절과 FAQ 2개 이상, 금지 표현 없음", () => {
  assert.ok(DAILY_CARD_GUIDE.sections.length >= 2);
  assert.ok(DAILY_CARD_GUIDE.faq.length >= 2);
  const texts = [
    ...DAILY_CARD_GUIDE.sections.flatMap((s) => [s.h, s.body]),
    ...DAILY_CARD_GUIDE.faq.flatMap((f) => [f.q, f.a]),
  ];
  for (const t of texts) assert.deepEqual(findBannedPhrases(t), [], t);
});

test("오늘의 카드 FAQ 는 FAQPage 구조화 데이터로", () => {
  const ld = JSON.parse(buildQuestionJsonLd(DAILY_CARD_GUIDE));
  assert.equal(ld["@type"], "FAQPage");
  assert.equal(ld.mainEntity.length, DAILY_CARD_GUIDE.faq.length);
});
