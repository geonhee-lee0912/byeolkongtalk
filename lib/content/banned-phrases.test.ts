import { test } from "node:test";
import assert from "node:assert/strict";
import { findBannedPhrases } from "./banned-phrases.ts";

test("적중 보장 표현을 잡는다", () => {
  assert.ok(findBannedPhrases("이 카드는 100% 맞아").includes("100%"));
  assert.ok(findBannedPhrases("정확히 맞혀 줄게").includes("정확히 맞"));
  assert.ok(findBannedPhrases("반드시 이루어져").includes("반드시 이루어"));
});

test("부적·굿 같은 표현을 잡는다", () => {
  assert.ok(findBannedPhrases("부적을 쓰면 돌아와").includes("부적"));
});

test("평범한 문장은 통과한다", () => {
  assert.deepEqual(findBannedPhrases("그 사람 마음은 열려 있는 쪽이야"), []);
});
