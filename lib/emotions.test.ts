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
import { buildTarotSystemMessage } from "./claude.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";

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

test("새해 고민 화법 단락엔 상담을 연 날 기준 대상 연도가 들어간다(12월부터 다음 해)", () => {
  const line = "이 상담의 대상 연도는 **2027년**이야";
  assert.ok(buildEmotionPersonaBlock(YEAR_TAG, new Date("2026-12-06T03:00:00Z")).includes(line));
  assert.ok(buildEmotionPersonaBlock(YEAR_TAG, new Date("2027-11-30T14:59:00Z")).includes(line)); // KST 11/30 23:59
  assert.ok(
    buildEmotionPersonaBlock(YEAR_TAG, new Date("2027-11-30T15:00:00Z")).includes("이 상담의 대상 연도는 **2028년**이야"),
  );
  // 다른 고민엔 연도 줄이 없다
  assert.ok(!buildEmotionPersonaBlock("재회할 수 있을까", new Date("2026-12-06T03:00:00Z")).includes("대상 연도"));
});

test("타로 시스템 메시지 — 새해 고민이면 상담을 연 날의 대상 연도가 모델에 간다", () => {
  const { dynamicPart } = buildTarotSystemMessage({
    spreadType: "three_card",
    spreadCategory: "year",
    concernText: "내년에는 이직할 수 있을까?",
    drawnCards: [],
    emotionTag: YEAR_TAG,
    openedAt: new Date("2026-12-06T03:00:00Z"),
    assistantTurnsSoFar: 0,
    cumulativeAssistantChars: 0,
  });
  assert.ok(dynamicPart.includes("이 상담의 대상 연도는 **2027년**이야"));
});

test("타로 채팅 라우트가 상담 행의 created_at 을 openedAt 으로 넘긴다", () => {
  const src = readFileSync(join(process.cwd(), "app/api/consultations/tarot/chat/route.ts"), "utf8");
  assert.ok(/\.select\(\s*"[^"]*\bcreated_at\b[^"]*"\s*\)/.test(src), "상담 행 select 에 created_at 이 없다");
  assert.ok(/openedAt:\s*new Date\(reading\.created_at\)/.test(src), "openedAt 을 상담 행 created_at 으로 넘기지 않는다");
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

test("emotion_label_renames_ssum", () => {
  assert.equal(emotionLabel("썸, 이 관계 어떻게 될까", new Date()), "짝사랑·썸, 이어질까");
});
