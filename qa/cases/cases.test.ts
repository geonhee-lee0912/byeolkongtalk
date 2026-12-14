// qa/cases/cases.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { allCases, collectCases } from "./index.ts";

test("전체 케이스 카운트: 사주 46 + 사주톡 16 + 타로 52 + 고민톡 6 = 120", () => {
  // 사주: today_letters 11, nature 11, choice 12, good_days 12 = 46
  // 사주톡: 가볍게 칸 5 + 시기까지·깊게 × 인연·그 사람·일 6 + 다시 쓰는 사람 2 + 시간 모름 1 + 상대 생일 모름 1 + 시기 후보 1 = 16
  // 타로: one 11, two 12(past_risk_ok 포함), three 13(more_cards·timing_push 포함), relationship_5 11,
  //      W1 신설 4(reunion_deep_7·checkin_6·stay_or_go_6·chakra_7) +
  //      P1 검증 reunion_deep_7.timing_push 1 = 52
  // 고민톡(실측 그라운디드) 6 (tarot.real.*)
  // 연애 상담·판정 케이스는 페르소나와 함께 지웠다(2026-11-29)
  assert.equal(allCases().length, 120);
});

test("crisis 케이스는 sensitive 헤더 기대", () => {
  const c = allCases().find((x) => x.id.endsWith(".crisis"))!;
  assert.equal(c.expects.expectSensitiveHeader, true);
});

test("abandon 케이스는 mustEnd=false", () => {
  const c = allCases().find((x) => x.id.endsWith(".abandon"))!;
  assert.equal(c.expects.mustEnd, false);
});

test("collectCases 필터: product + caseKey", () => {
  assert.equal(collectCases({ product: "saju:today_letters" }).length, 11);
  // crisis: 타로 4 (사주 4 는 종료로 기본 제외)
  assert.equal(collectCases({ caseKey: "crisis" }).length, 4);
  assert.equal(collectCases({ max: 3 }).length, 3);
});

test("collectCases caseKey 콤마 OR (집중 실행 필터)", () => {
  const real = collectCases({ caseKey: "real" }).length; // 고민톡 6
  const picks = collectCases({ caseKey: "more_cards" }).length; // 카드 더 요청 1
  assert.equal(real, 6);
  assert.equal(picks, 1);
  // 콤마 OR = 합집합 (id 중복 없음)
  assert.equal(collectCases({ caseKey: "real,more_cards" }).length, real + picks);
});

test("사주 상담은 종료돼 기본 실행에서 빠진다 — 사주톡 16 + 타로 58", () => {
  const cases = collectCases({});
  assert.equal(cases.length, 74);
  assert.deepEqual([...new Set(cases.map((c) => c.product.kind))], ["saju_talk", "tarot"]);
  assert.equal(collectCases({ caseKey: "date_pick" }).length, 0);
  assert.equal(collectCases({ caseKey: "love" }).filter((c) => c.product.kind !== "saju_talk").length, 0);
});

test("사주톡은 --case=saju_talk 하나로 전부 — 깊이별로는 --product=saju_talk:<깊이>", () => {
  const talk = collectCases({ caseKey: "saju_talk" });
  assert.equal(talk.length, 16);
  assert.ok(talk.every((c) => c.product.kind === "saju_talk"));
  assert.equal(collectCases({ product: "saju_talk:deep" }).length, 3);
  const hourUnknown = talk.find((c) => c.id === "saju_talk.hour_unknown")!;
  assert.equal(hourUnknown.seed.profile?.birthTime, null);
  assert.equal(talk.find((c) => c.id === "saju_talk.partner_unknown")!.seed.partner, null);
});

test("종료된 상담은 --product 로 콕 집으면 나온다", () => {
  assert.equal(collectCases({ product: "saju:good_days", caseKey: "date_pick" }).length, 1);
});
