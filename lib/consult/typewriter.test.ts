import { test } from "node:test";
import assert from "node:assert/strict";
import { nextTyped } from "./typewriter.ts";

// 사주 대화 글자 효과 — 한 틱에 한 글자(타로 대화와 같은 속도로 화면이 부른다)
test("one_char_per_tick", () => {
  assert.equal(nextTyped("안녕", 0, false), 1);
  assert.equal(nextTyped("안녕", 1, false), 2);
  assert.equal(nextTyped("안녕", 2, false), 2);
});

// [PILLAR:day]·[RECO:x]·[END] 같은 표시는 한 번에 넘긴다 — 글자 하나씩 비치거나 멈춘 듯 보이지 않게
test("skips_whole_marker", () => {
  const t = "말[PILLAR:day]다음";
  assert.equal(nextTyped(t, 1, false), "말[PILLAR:day]".length);
});

// 아직 닫히지 않은 표시는 스트림이 더 올 때까지 기다린다
test("waits_on_open_marker_while_streaming", () => {
  assert.equal(nextTyped("말[PILL", 1, false), 1);
  assert.equal(nextTyped("말[", 1, false), 1);
});

// 스트림이 끝났는데 안 닫혔으면(표시가 아니었다) 그냥 한 글자씩
test("unclosed_bracket_after_done_moves_on", () => {
  assert.equal(nextTyped("말[PILL", 1, true), 2);
});

// 대문자로 시작하지 않는 대괄호는 보통 글자다
test("plain_bracket_is_text", () => {
  assert.equal(nextTyped("[참고] 말", 0, false), 1);
});
