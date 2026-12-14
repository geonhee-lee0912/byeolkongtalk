import { test } from "node:test";
import assert from "node:assert/strict";
import { consultCardTitle, consultCardTalkSubtext } from "./title.ts";

const NOW = new Date("2026-12-13T03:00:00Z");

test("talk_title_uses_concern_card_label_not_raw_tag", () => {
  const t = (tag: string) => consultCardTitle({ consultationType: "saju", emotionTag: tag, sajuProduct: "talk_light" }, NOW);
  assert.equal(t("saju_talk:love"), "나 언제, 어떤 사람 만나?");
  assert.equal(t("saju_talk:partner"), "그 사람이랑 나, 어떻게 될까");
  assert.equal(t("saju_talk:work"), "일·진로·시험");
  // 연도 칸은 만든 때와 상관없이 같은 이름(보는 달에 따라 연도가 바뀌지 않게)
  assert.equal(t("saju_talk:year"), "올해·내년 흐름");
  // '직접 쓸게'는 고르는 말이라 제목으로는 '직접 쓴 고민'
  assert.equal(t("saju_talk:free"), "직접 쓴 고민");
  for (const tag of ["saju_talk:love", "saju_talk:free"]) assert.ok(!t(tag).includes("saju_talk"));
});

test("talk_subtext_is_depth_label", () => {
  assert.equal(consultCardTalkSubtext({ emotionTag: "saju_talk:love", sajuProduct: "talk_timing" }), "인연 오는 시기까지");
  assert.equal(consultCardTalkSubtext({ emotionTag: "saju_talk:work", sajuProduct: "talk_deep" }), "10년 일의 흐름");
  // 사주톡이 아니면 없음
  assert.equal(consultCardTalkSubtext({ emotionTag: "그 사람 마음이 궁금해", sajuProduct: "today_letters" }), null);
  assert.equal(consultCardTalkSubtext({ emotionTag: "saju_talk:love", sajuProduct: null }), null);
});

test("tarot_title_uses_display_label_stored_key_unchanged", () => {
  const t = (tag: string | null) => consultCardTitle({ consultationType: "tarot", emotionTag: tag, sajuProduct: null }, NOW);
  assert.equal(t("썸, 이 관계 어떻게 될까"), "짝사랑·썸, 이어질까");
  assert.equal(t("걔 속마음이 궁금해"), "걔 속마음이 궁금해");
  assert.equal(t(null), "고민 상담");
});

test("old_saju_title_keeps_tag", () => {
  assert.equal(consultCardTitle({ consultationType: "saju", emotionTag: "그 사람 마음이 궁금해", sajuProduct: "today_letters" }, NOW), "그 사람 마음이 궁금해");
  assert.equal(consultCardTitle({ consultationType: "saju", emotionTag: null, sajuProduct: null }, NOW), "고민 상담");
});
