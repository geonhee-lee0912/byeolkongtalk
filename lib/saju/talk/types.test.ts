import test from "node:test";
import assert from "node:assert/strict";
import { spreadAmountLine } from "../../tarot/spread-facts.ts";
import {
  SAJU_TALK_PRICE,
  talkProduct,
  depthFromProduct,
  talkEmotionTag,
  concernFromTag,
  depthLabel,
  depthDesc,
  talkAmountLine,
  talkThresholds,
  talkFirstAnswerRange,
  isTalkConcern,
  isTalkDepth,
} from "./types.ts";
import { WRAP_THRESHOLDS } from "../../tarot/constants.ts";
import { firstAnswerRange } from "../../tarot/spread-facts.ts";
import { applyWrapBonuses } from "../../tarot/thresholds.ts";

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

// 시기 더 짚기 = 대화 +2턴(타로 '한 장 더'와 같은 식) — 식은 lib/tarot/thresholds.ts applyWrapBonuses 한 곳
test("talk_timing_purchase_adds_two_turns", () => {
  for (const d of ["light", "timing"] as const) {
    const b = talkThresholds(d);
    assert.deepEqual(applyWrapBonuses(b, 0, 1), {
      convergeStartTurn: b.convergeStartTurn + 2,
      convergeStartChars: b.convergeStartChars + 800,
      hardCapTurn: b.hardCapTurn + 2,
      hardCapChars: b.hardCapChars + 800,
      absTurnCap: b.absTurnCap + 2,
    });
    assert.deepEqual(applyWrapBonuses(b, 0, 0), b);
  }
});

test("talk_extend_sets_hardcap_to_abs", () => {
  for (const d of ["light", "timing", "deep"] as const) {
    const t = applyWrapBonuses(talkThresholds(d), 4, 0);
    assert.equal(t.hardCapTurn, t.absTurnCap);
    assert.equal(t.absTurnCap, talkThresholds(d).absTurnCap + 4);
  }
});

// 풀이 고르기 깊이 카드 — 분량 줄은 같은 가격 타로 배열과 같은 말(가볍게=투카드 · 시기까지=쓰리카드 · 깊게=재회 5카드)
test("talk_amount_line_matches_same_price_spread", () => {
  assert.equal(talkAmountLine("light"), spreadAmountLine("two_card"));
  assert.equal(talkAmountLine("timing"), spreadAmountLine("three_card"));
  assert.equal(talkAmountLine("deep"), spreadAmountLine("relationship_5"));
});

test("depth_desc_every_cell_filled", () => {
  for (const c of ["love", "partner", "work", "year", "free"] as const) {
    for (const d of ["light", "timing", "deep"] as const) assert.ok(depthDesc(c, d).length > 0, `${c}/${d}`);
  }
});

// 다른 사람 사주로 볼 때 — '나·내'가 든 이름·설명만 '그 사람'으로, 나머지는 그대로(운영자 12-13)
test("depth_names_for_other_subject", () => {
  assert.equal(depthLabel("work", "light", false), "그 사람에게 맞는 일");
  assert.equal(depthLabel("love", "light", false), "그 사람 인연의 결");
  assert.equal(depthLabel("work", "light"), "나에게 맞는 일");
  assert.equal(depthLabel("work", "timing", false), depthLabel("work", "timing"));
  assert.equal(depthDesc("work", "light", false), "그 사람 강점과 잘 맞는 일하는 방식");
  assert.equal(depthDesc("love", "light", false), "잘 맞는 사람, 그 사람이 사랑하는 방식");
  for (const c of ["love", "work", "year", "free"] as const) {
    for (const d of ["light", "timing", "deep"] as const) {
      assert.ok(!/(^|\s)(나|내)(에게|와|가|\s)/.test(depthLabel(c, d, false)), `${c}.${d} label`);
      assert.ok(!/(^|\s)(나|내)(에게|와|가|\s)/.test(depthDesc(c, d, false)), `${c}.${d} desc`);
    }
  }
});

// 깊이 칸 그림 — 고민·깊이마다 기존 운세 그림 하나(운영자 12-13). 'year' = 그때 파는 연도 판 그림
test("depth_icons_exist", async () => {
  const { depthIcon } = await import("./types.ts");
  const { existsSync } = await import("node:fs");
  for (const c of ["love", "partner", "work", "year", "free"] as const) {
    const keys = (["light", "timing", "deep"] as const).map((d) => depthIcon(c, d));
    assert.equal(new Set(keys).size, 3, `${c}: 세 칸 그림이 서로 달라야`);
    for (const k of keys) {
      if (k === "year") continue;
      assert.ok(existsSync(new URL(`../../../public/icons/fortune/${k}.webp`, import.meta.url)), `${c}: ${k}.webp`);
    }
  }
  assert.equal(depthIcon("work", "light"), "talent_path");
  assert.equal(depthIcon("year", "light"), "year");
});
