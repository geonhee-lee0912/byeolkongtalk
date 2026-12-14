import { test } from "node:test";
import assert from "node:assert/strict";
import { readingCategory } from "./category.ts";

const base = { consultationType: undefined, emotionTag: null } as const;

// 고민 상담 = 타로·사주 대화 한 칸, 사주 운세 = 리포트만(운영자 12-13 — 첫 탭 '고민 상담'과 같은 묶음)
test("타로 상담 → consult", () => {
  assert.equal(readingCategory({ ...base, consultationType: "tarot" }), "consult");
});
test("사주톡 대화(saju_talk 태그) → consult", () => {
  assert.equal(readingCategory({ consultationType: "saju", emotionTag: "saju_talk:work" }), "consult");
});
test("시뮬 → sim", () => {
  assert.equal(readingCategory({ ...base, consultationType: "relationship_sim" }), "sim");
});
test("관계 상담 → relationship", () => {
  assert.equal(readingCategory({ ...base, consultationType: "relationship" }), "relationship");
});
test("운세(emotion_tag=fortune_*) → fortune", () => {
  assert.equal(readingCategory({ ...base, emotionTag: "fortune:daily" }), "fortune");
});
test("옛 사주 상담(fortune 태그 아님) → consult", () => {
  assert.equal(readingCategory({ ...base, consultationType: "saju" }), "consult");
});
test("타로맛 운세(consultationType=tarot + fortune emotion_tag) → fortune (consult 아님)", () => {
  assert.equal(readingCategory({ consultationType: "tarot", emotionTag: "fortune:tarot_love" }), "fortune");
});
