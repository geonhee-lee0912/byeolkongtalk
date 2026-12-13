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
