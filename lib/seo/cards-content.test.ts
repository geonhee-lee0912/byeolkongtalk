import { test } from "node:test";
import assert from "node:assert/strict";
import { CARD_CONTENT, validateCardEntry } from "./cards-content.ts";

const ok = {
  intro: "가".repeat(150),
  uprightLove: "나".repeat(200),
  reversedLove: "다".repeat(200),
  byPosition: "라".repeat(120),
  advice: "마".repeat(80),
  oneLiner: "두 마음이 마주 보는 카드",
};

test("정상 항목은 오류 없음", () => {
  assert.deepEqual(validateCardEntry("the-lovers", ok), []);
});

test("없는 카드 슬러그", () => {
  assert.ok(validateCardEntry("no-such-card", ok).length >= 1);
});

test("uprightLove 199자면 오류", () => {
  assert.ok(validateCardEntry("the-lovers", { ...ok, uprightLove: "나".repeat(199) }).some((e) => e.includes("uprightLove")));
});

test("byPosition 이 없으면 오류", () => {
  const { byPosition: _drop, ...rest } = ok;
  assert.ok(validateCardEntry("the-lovers", rest).some((e) => e.includes("byPosition")));
});

test("oneLiner 41자면 오류", () => {
  assert.ok(validateCardEntry("the-lovers", { ...ok, oneLiner: "가".repeat(41) }).some((e) => e.includes("oneLiner")));
});

test("금지 표현", () => {
  assert.ok(validateCardEntry("the-lovers", { ...ok, advice: "반드시 이루어" + "마".repeat(80) }).some((e) => e.includes("금지 표현")));
});

test("계약: 공개된 카드 뜻은 전부 통과", () => {
  for (const [slug, e] of Object.entries(CARD_CONTENT)) assert.deepEqual(validateCardEntry(slug, e), [], `카드 ${slug}`);
});
