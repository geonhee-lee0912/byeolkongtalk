import { test } from "node:test";
import assert from "node:assert/strict";
import {
  YEAR_TAG,
  yearTagLabel,
  emotionLabel,
  CONCERN_LIST_OPTIONS,
  EMOTION_OPTIONS,
  LOVE_TAGS,
  OTHER_TAGS,
  normalizeEmotionTag,
  yearConcernExamples,
} from "./emotions.ts";
import { buildEmotionPersonaBlock } from "./emotion-persona.ts";

test("새해 고민 — 화면 이름만 연도가 붙는다(12월부터 다음 해)", () => {
  assert.equal(yearTagLabel(new Date("2026-11-30T14:59:00Z")), "2026년, 나 어떻게 될까"); // KST 11/30 23:59
  assert.equal(yearTagLabel(new Date("2026-11-30T15:00:00Z")), "2027년, 나 어떻게 될까"); // KST 12/1 00:00
  assert.equal(emotionLabel(YEAR_TAG, new Date("2027-03-01T00:00:00Z")), "2027년, 나 어떻게 될까");
  assert.equal(emotionLabel("재회할 수 있을까", new Date()), "재회할 수 있을까");
  assert.equal(emotionLabel("모르는 옛 태그", new Date()), "모르는 옛 태그");
});

test("새해 고민은 고민 목록(/start·가이드)에 안 들어간다", () => {
  assert.ok(!CONCERN_LIST_OPTIONS.some((o) => o.tag === YEAR_TAG));
  assert.equal(CONCERN_LIST_OPTIONS.length, LOVE_TAGS.length + OTHER_TAGS.length);
  assert.ok(EMOTION_OPTIONS.some((o) => o.tag === YEAR_TAG));
  assert.equal(normalizeEmotionTag(YEAR_TAG), YEAR_TAG);
});

test("새해 고민엔 화법 단락이 붙는다", () => {
  const block = buildEmotionPersonaBlock(YEAR_TAG);
  assert.ok(block.includes("새해 한 해의 흐름이 궁금한 고민이야."));
});

test("새해 고민 예시 4개 — 그 해 연도, 고민 적기 길이(10~200자) 안", () => {
  const ex = yearConcernExamples(new Date("2026-12-01T00:00:00Z"));
  assert.deepEqual(ex, [
    "2027년 내 연애는 어떻게 흘러갈까?",
    "2027년 일·이직 흐름이 궁금해",
    "2027년 돈 흐름이 궁금해",
    "2027년 한 해 전체 흐름이 궁금해",
  ]);
  for (const s of ex) assert.ok(s.length >= 10 && s.length <= 200, s);
});
