import { test } from "node:test";
import assert from "node:assert/strict";
import { isTimingOfferCandidate, timingOfferedBefore, TIMING_OFFER_MARKER } from "./offer.ts";

const base = {
  userText: "그래서 몇 월쯤 연락이 올까?",
  depth: "light" as const,
  concern: "love" as const,
  clarifierCount: 0,
  mode: "free" as const,
  crisis: false,
  alreadyOffered: false,
};

test("asks_when_timing_question", () => {
  assert.equal(isTimingOfferCandidate(base), true);
  for (const userText of ["언제쯤 만날까?", "몇 년 뒤에 결혼해?", "이직 시기가 궁금해", "타이밍이 언제야", "올해 안에 될까", "내년엔 어때?", "몇월에 움직일까"])
    assert.equal(isTimingOfferCandidate({ ...base, userText }), true, userText);
  assert.equal(isTimingOfferCandidate({ ...base, depth: "timing" }), true);
  // 시기를 묻지 않는 말은 후보가 아니다
  assert.equal(isTimingOfferCandidate({ ...base, userText: "그 사람 성격은 어때?" }), false);
});

// 2026-12-19 운영 대화: "나중에라도 미련이…"·"그 사람이 나중에 연락할까" 같은 시기 질문이 후보에서 빠졌다
test("asks_when_later_or_near_term", () => {
  for (const userText of [
    "걔는 나중에라도 미련이",
    "그 사람이 나중에 연락할까 안할까",
    "조만간 만날 수 있을까",
    "이번 달 안에 연락 올 수 있을까",
    "이번달안에연락올수잇을까",
    "다음달에 사과하는 게 나을까",
    "몇 주 안에 연락이 올까",
    "몇 달 뒤에 보내는 게 나을까",
    "며칠?",
  ])
    assert.equal(isTimingOfferCandidate({ ...base, userText }), true, userText);
});

// 지난 일을 말하는 '며칠 전·몇 주 만에·몇 달째'는 시기 질문이 아니다. '지금'·'요즘'은 사연 속에 너무 흔해 일부러 넣지 않았다
test("not_past_durations_or_now", () => {
  for (const userText of [
    "며칠전부터 인사랑 업무대화를 시작했어",
    "헤어지고 나서 몇주만에 다른 사람이 생긴 것 같아",
    "몇 달 전에 마음이 식었다고 했어",
    "몇 달째 연락이 없어",
    "지금 그 사람은 어떤 마음일까",
    "요즘 카톡이 너무 사무적이야",
  ])
    assert.equal(isTimingOfferCandidate({ ...base, userText }), false, userText);
});

test("no_offer_on_deep", () => {
  assert.equal(isTimingOfferCandidate({ ...base, depth: "deep" }), false);
});

test("no_offer_twice", () => {
  // 이미 제안한 대화 · 이미 산 대화
  assert.equal(isTimingOfferCandidate({ ...base, alreadyOffered: true }), false);
  assert.equal(isTimingOfferCandidate({ ...base, clarifierCount: 1 }), false);
  // 제안 여부는 칩을 띄우는 파서와 같은 눈(대소문자 무시)으로 센다
  assert.equal(timingOfferedBefore(["풀이…", `시기를 더 짚어 보면 이 부분이 더 보여.\n${TIMING_OFFER_MARKER}`]), true);
  assert.equal(timingOfferedBefore(["…\n[RECO:Saju:Timing]"]), true);
  assert.equal(timingOfferedBefore(["…\n[RECO:tarot:clarifier]", "[RECO:extend]"]), false);
  assert.equal(timingOfferedBefore([]), false);
});

test("no_offer_in_converge", () => {
  assert.equal(isTimingOfferCandidate({ ...base, mode: "converge" }), false);
  assert.equal(isTimingOfferCandidate({ ...base, mode: "hardcap" }), false);
});

test("no_offer_in_crisis", () => {
  assert.equal(isTimingOfferCandidate({ ...base, crisis: true }), false);
});

test("no_offer_on_year_timing", () => {
  // 올해·내년 + 시기까지 는 달별 흐름을 처음부터 받는다 — 깊게와 같이 제안하지 않는다
  assert.equal(isTimingOfferCandidate({ ...base, depth: "timing", concern: "year" }), false);
  assert.equal(isTimingOfferCandidate({ ...base, depth: "light", concern: "year" }), true);
  assert.equal(isTimingOfferCandidate({ ...base, depth: "timing", concern: "love" }), true);
});
