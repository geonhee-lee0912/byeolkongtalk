import test from "node:test";
import assert from "node:assert/strict";
import {
  SAJU_TALK_PRICE,
  talkProduct,
  depthFromProduct,
  talkEmotionTag,
  concernFromTag,
  depthLabel,
  talkThresholds,
  talkFirstAnswerRange,
  isTalkConcern,
  isTalkDepth,
} from "./types.ts";
import { WRAP_THRESHOLDS } from "../../tarot/constants.ts";
import { firstAnswerRange } from "../../tarot/spread-facts.ts";

test("가격 15/25/40", () => assert.deepEqual(SAJU_TALK_PRICE, { light: 15, timing: 25, deep: 40 }));
test("깊이 ↔ saju_product 왕복", () => {
  for (const d of ["light", "timing", "deep"] as const) assert.equal(depthFromProduct(talkProduct(d)), d);
  assert.equal(depthFromProduct("today_letters"), null);
  assert.equal(depthFromProduct(null), null);
});
test("고민 ↔ emotion_tag 왕복, fortune: 태그와 안 겹침", () => {
  assert.equal(talkEmotionTag("partner"), "saju_talk:partner");
  assert.equal(concernFromTag("saju_talk:work"), "work");
  assert.equal(concernFromTag("fortune:love_self"), null);
  assert.equal(concernFromTag("saju_talk:money"), null);
  for (const c of ["love", "partner", "work", "year", "free"] as const) assert.ok(talkEmotionTag(c).length <= 40);
});
test("깊이 이름 — 설계 §6 표 그대로", () => {
  assert.equal(depthLabel("love", "light"), "내 인연의 결");
  assert.equal(depthLabel("love", "timing"), "인연 오는 시기까지");
  assert.equal(depthLabel("love", "deep"), "배우자상 · 시기 달력");
  assert.equal(depthLabel("partner", "deep"), "두 사람 궁합 지도(앞으로 3년)");
  assert.equal(depthLabel("work", "timing"), "올해·내년 움직일 때");
  assert.equal(depthLabel("year", "deep"), "달별 + 3년");
  assert.equal(depthLabel("free", "light"), "가볍게");
});
test("대화 길이·분량 = 같은 가격 타로", () => {
  assert.deepEqual(talkThresholds("light"), WRAP_THRESHOLDS.two_card);
  assert.deepEqual(talkThresholds("timing"), WRAP_THRESHOLDS.three_card);
  assert.deepEqual(talkThresholds("deep"), WRAP_THRESHOLDS.relationship_5);
  assert.deepEqual(talkFirstAnswerRange("deep"), firstAnswerRange(5));
});
test("타입 가드", () => {
  assert.ok(isTalkConcern("free") && !isTalkConcern("money") && !isTalkConcern(1));
  assert.ok(isTalkDepth("deep") && !isTalkDepth("x") && !isTalkDepth(null));
});
