import { test } from "node:test";
import assert from "node:assert/strict";
import { calcSaju, calcTemporalLuck, calcDaeun, type SajuInput, type SajuResult } from "../calc.ts";
import { firstAnswerRange } from "../../tarot/spread-facts.ts";
import { buildSystemMessage } from "../../claude.ts";
import { buildTalkMaterial } from "./material.ts";
import { buildSajuTalkDynamic, talkConcernLabel, type SajuTalkPromptInput } from "./prompt.ts";
import { visitForPrompt, type SajuTalkPromptVisit } from "./visit.ts";
import type { SajuTalkConcern, SajuTalkDepth } from "./types.ts";
import { TIMING_OFFER_MARKER } from "./offer.ts";

const BASE = new Date(2026, 11, 13);
const INPUT: SajuInput = { year: 1990, month: 5, day: 15, hour: 14, minute: 0, gender: "female" };
const saju = calcSaju(INPUT);
const noHour = calcSaju({ ...INPUT, hour: null });
const partnerSaju = calcSaju({ year: 1992, month: 9, day: 3, hour: 9, minute: 0, gender: "male" });
const temporal = calcTemporalLuck(BASE, 1990);
const daeun = calcDaeun(INPUT, 9);
const FIRST: SajuTalkPromptVisit = { kind: "first", subjectIsSelf: true, sameMonth: false };

function input(
  o: Partial<{
    s: SajuResult;
    concern: SajuTalkConcern;
    depth: SajuTalkDepth;
    visit: SajuTalkPromptVisit;
    timingExtra: boolean;
    timingOfferCandidate: boolean;
    timingJustOpened: boolean;
  }> = {}
): SajuTalkPromptInput {
  const concern = o.concern ?? "love";
  const depth = o.depth ?? "timing";
  return {
    concern,
    depth,
    visit: o.visit ?? FIRST,
    material: buildTalkMaterial({
      saju: o.s ?? saju,
      partner: concern === "partner" ? partnerSaju : null,
      concern,
      depth,
      timingExtra: o.timingExtra ?? false,
      base: BASE,
      birthYear: 1990,
      daeun,
    }),
    names: { self: "너", partner: concern === "partner" ? "구름" : undefined },
    timingOfferCandidate: o.timingOfferCandidate ?? false,
    timingJustOpened: o.timingJustOpened ?? false,
    todayPillarHanja: temporal.day.hanja,
    thisMonthPillarHanja: temporal.month.hanja,
  };
}

const range = (n: number) => {
  const r = firstAnswerRange(n);
  return `${r.min.toLocaleString("ko-KR")}~${r.max.toLocaleString("ko-KR")}자`;
};

test("first_turn_has_range_for_depth", () => {
  const timing = buildSajuTalkDynamic(input({ depth: "timing" }), true);
  assert.ok(timing.includes("[첫 풀이 분량]"));
  assert.ok(timing.includes(range(3)), timing);
  assert.ok(buildSajuTalkDynamic(input({ depth: "light" }), true).includes(range(2)));
  assert.ok(buildSajuTalkDynamic(input({ depth: "deep" }), true).includes(range(5)));
  assert.ok(timing.startsWith("[사주톡: "));
  // 깊이마다 칸이 더해진다 — 가볍게엔 시기·깊은 판 칸이 없고, 깊게엔 둘 다
  const order = (d: SajuTalkDepth) => buildSajuTalkDynamic(input({ depth: d }), true).split("\n").find((l) => l.startsWith("[첫 풀이 순서]")) ?? "";
  assert.ok(!order("light").includes("[시기]") && !order("light").includes("[깊은 판"));
  assert.ok(order("timing").includes("[시기]") && !order("timing").includes("[깊은 판"));
  assert.ok(order("deep").includes("[시기]") && order("deep").includes("[깊은 판"));
  assert.ok(order("deep").indexOf("[깊은 판") < order("deep").indexOf("종합"));
});

test("same_visit_has_prev_lines", () => {
  const visit: SajuTalkPromptVisit = {
    kind: "same",
    subjectIsSelf: true,
    prevReadingId: "r1",
    prevQuestion: "지난번 고민 한 줄",
    prevClosing: "지난번 마무리 한 줄",
    sameMonth: false,
  };
  const text = buildSajuTalkDynamic(input({ visit }), true);
  assert.ok(text.includes("같은 고민 다시"));
  assert.ok(text.includes("지난번 고민 한 줄"));
  assert.ok(text.includes("지난번 마무리 한 줄"));
  // 마무리가 없으면 빈 칸이 아니라 기록 없음
  assert.ok(buildSajuTalkDynamic(input({ visit: { ...visit, prevClosing: null } }), true).includes("(기록 없음)"));
});

test("purged_prev_reads_as_other_without_quote", () => {
  // 동의 철회로 지난 상담의 고민 글이 지워졌으면 '같은 고민 다시'의 인용 줄을 만들지 않고 다른 고민으로
  const visit = visitForPrompt(
    { kind: "same", subjectIsSelf: true, prevReadingId: "r1", sameMonth: true },
    { question: null, has_sensitive: false },
    [],
  );
  const text = buildSajuTalkDynamic(input({ visit }), true);
  assert.ok(text.includes("[이번 상담 차례: 다른 고민]"));
  assert.ok(!text.includes("같은 고민 다시"));
  assert.ok(!text.includes("지난 고민 한 줄") && !text.includes("지난번엔"));
});

test("same_month_uses_today_pillar", () => {
  const visit: SajuTalkPromptVisit = { kind: "same", subjectIsSelf: true, prevQuestion: "q", prevClosing: null, sameMonth: true };
  const text = buildSajuTalkDynamic(input({ visit }), true);
  assert.ok(text.includes("이번 달 기운이 지난번과 같으니 오늘의 두 글자를 바뀐 재료로"));
  assert.ok(text.includes(temporal.day.hanja));
  const other = buildSajuTalkDynamic(input({ visit: { ...visit, sameMonth: false } }), true);
  assert.ok(!other.includes("오늘의 두 글자"));
  assert.ok(other.includes(temporal.month.hanja));
});

test("candidate_turn_has_offer_guide_and_marker", () => {
  const text = buildSajuTalkDynamic(input({ timingOfferCandidate: true }), false);
  assert.ok(text.includes("'시기 더 짚기' 제안 판단"));
  assert.ok(text.includes(TIMING_OFFER_MARKER));
  assert.ok(text.includes("시기를 더 짚어 보면"));
  assert.ok(!buildSajuTalkDynamic(input({ timingOfferCandidate: false }), false).includes(TIMING_OFFER_MARKER));
  // 빌더도 자유 구간 밖·위기에선 지시를 뺀다(방어)
  const sys = (over: object) =>
    buildSystemMessage({
      saju: { ...saju, temporal },
      talk: input({ timingOfferCandidate: true }),
      concernText: "언제쯤 만날까?",
      assistantTurnsSoFar: 1,
      cumulativeAssistantChars: 1500,
      ...over,
    }).dynamicPart;
  assert.ok(sys({}).includes(TIMING_OFFER_MARKER));
  assert.ok(!sys({ crisisActive: true }).includes(TIMING_OFFER_MARKER));
  assert.ok(!sys({ forceEnd: true }).includes(TIMING_OFFER_MARKER));
  assert.ok(!sys({ assistantTurnsSoFar: 12 }).includes(TIMING_OFFER_MARKER));
});

test("non_first_turn_has_no_range", () => {
  const text = buildSajuTalkDynamic(input({ depth: "timing" }), false);
  assert.ok(!text.includes("[첫 풀이 분량]"));
  assert.ok(!text.includes("[첫 풀이 순서]"));
  assert.ok(text.includes("[이 고민에서 볼 자리]"));
});

test("timing_just_opened_turn", () => {
  const text = buildSajuTalkDynamic(input({ timingExtra: true, timingJustOpened: true }), false);
  assert.ok(text.includes("방금 시기를 더 열었어 — 새로 들어온 시기 재료로 풀어줘(정리 톤 금지)"));
  assert.ok(!buildSajuTalkDynamic(input({ timingExtra: true }), false).includes("방금 시기를 더 열었어"));
});

test("no_korean_ganji_in_dynamic", () => {
  const STEM_KR = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
  const BRANCH_KR = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];
  const ganji: string[] = [];
  for (let i = 0; i < 60; i++) ganji.push(STEM_KR[i % 10] + BRANCH_KR[i % 12]);
  const visits: SajuTalkPromptVisit[] = [
    FIRST,
    { kind: "first", subjectIsSelf: false, sameMonth: false },
    { kind: "same", subjectIsSelf: true, prevQuestion: "q", prevClosing: "c", sameMonth: true },
    { kind: "same", subjectIsSelf: true, prevQuestion: "q", prevClosing: null, sameMonth: false },
    { kind: "other", subjectIsSelf: true, sameMonth: false },
  ];
  const concerns: SajuTalkConcern[] = ["love", "partner", "work", "year", "free"];
  const depths: SajuTalkDepth[] = ["light", "timing", "deep"];
  for (const s of [saju, noHour])
    for (const concern of concerns)
      for (const depth of depths)
        for (const visit of visits)
          for (const turns of [0, 1]) {
            const { dynamicPart } = buildSystemMessage({
              saju: { ...s, temporal },
              talk: input({ s, concern, depth, visit, timingOfferCandidate: turns === 1, timingJustOpened: turns === 1 }),
              concernText: "올해 안에 좋은 인연이 올까?",
              emotionTag: `saju_talk:${concern}`,
              turnSignals: { turnClose: "ask" },
              assistantTurnsSoFar: turns,
              cumulativeAssistantChars: turns * 1500,
            });
            for (const g of ganji) assert.ok(!dynamicPart.includes(g), `${g} in ${concern}/${depth}/${visit.kind}/${turns}`);
            // 옛 상품 경로의 조각이 섞이지 않는다
            assert.ok(!dynamicPart.includes("[사주 상품:"));
            assert.ok(!dynamicPart.includes("## 첫 턴 가이드"));
            assert.ok(!dynamicPart.includes("[오늘의 기운]"));
          }
});

test("hour_unknown_has_no_hour_line", () => {
  const { dynamicPart } = buildSystemMessage({
    saju: { ...noHour, temporal },
    talk: input({ s: noHour }),
    concernText: "q",
    assistantTurnsSoFar: 0,
    cumulativeAssistantChars: 0,
  });
  assert.ok(!dynamicPart.includes("시주:"));
  assert.ok(dynamicPart.includes("태어난 시간 모름"));
  assert.ok(!dynamicPart.includes("[PILLAR:hour]"));
  const known = buildSystemMessage({
    saju: { ...saju, temporal },
    talk: input(),
    concernText: "q",
    assistantTurnsSoFar: 0,
    cumulativeAssistantChars: 0,
  }).dynamicPart;
  assert.ok(known.includes(`시주: ${saju.pillars.hour.hanja}`));
});

// 옛 사주 상품 경로는 그대로 — talk 가 없으면 상품 첫 턴 가이드·[사주 상품]·오늘의 기운이 들어간다
test("old_product_path_unchanged", () => {
  const { dynamicPart } = buildSystemMessage({
    saju: { ...saju, temporal },
    sajuProduct: "today_letters",
    concernText: "q",
    assistantTurnsSoFar: 0,
    cumulativeAssistantChars: 0,
  });
  assert.ok(dynamicPart.includes("[사주 상품: today_letters]"));
  assert.ok(dynamicPart.includes(`## 첫 턴 가이드 — "오늘 들어온 글자"`));
  assert.ok(dynamicPart.includes("[오늘의 기운]"));
  assert.ok(!dynamicPart.includes("[사주톡:"));
});

// 시기 더 짚기를 산 직후 턴 — 타로 '한 장 더' 재개 턴처럼 마무리 가이드를 싣지 않는다
test("just_opened_turn_has_no_close_guide", () => {
  const sys = (justOpened: boolean, over: object = {}) =>
    buildSystemMessage({
      saju: { ...saju, temporal },
      talk: input({ timingExtra: true, timingJustOpened: justOpened }),
      concernText: "q",
      assistantTurnsSoFar: 7,
      cumulativeAssistantChars: 9000,
      thresholdOverride: { convergeStartTurn: 7, convergeStartChars: 0, hardCapTurn: 9, hardCapChars: 0, absTurnCap: 12 },
      ...over,
    }).dynamicPart;
  // 보너스 없이는 수렴 모드였던 자리
  assert.ok(sys(false).includes("## 수렴 모드"));
  const text = sys(true);
  assert.ok(text.includes("방금 시기를 더 열었어"));
  for (const marker of ["## 수렴 모드", "## 마무리 단계", "## ⚠️ 마무리 의무", "그레이스풀 마무리"]) {
    assert.ok(!text.includes(marker), marker);
  }
  // 자연 마무리선 위에서도 마찬가지, 절대 턴캡·마무리 버튼은 그대로 닫는다
  const nat = sys(true, { assistantTurnsSoFar: 8 });
  assert.ok(!nat.includes("## 마무리 단계"));
  assert.ok(sys(true, { assistantTurnsSoFar: 11 }).includes("## ⚠️ 마무리 의무"));
  assert.ok(sys(true, { forceEnd: true }).includes("## ⚠️ 마무리 의무"));
});

test("talk_closing_mentions_same_concern_again", () => {
  const talkHard = buildSystemMessage({
    saju: { ...saju, temporal },
    talk: input(),
    concernText: "q",
    assistantTurnsSoFar: 3,
    cumulativeAssistantChars: 1000,
    forceEnd: true,
  }).dynamicPart;
  assert.ok(talkHard.includes("같은 고민으로 다시 보기"));
  assert.ok(!talkHard.includes("이 고민 이어가기"));
});

test("old_closing_has_no_talk_hint", () => {
  const { dynamicPart } = buildSystemMessage({
    saju: { ...saju, temporal },
    sajuProduct: "today_letters",
    concernText: "q",
    assistantTurnsSoFar: 3,
    cumulativeAssistantChars: 1000,
    forceEnd: true,
  });
  assert.ok(!dynamicPart.includes("같은 고민으로 다시 보기"));
});

test("year_label_follows_card_title_in_december", () => {
  // 12월엔 칸이 '2027년 흐름' — 머리줄도 '올해·내년'이 아니라 그 해로(별콩이가 2027년을 '올해'라 부르지 않게)
  assert.equal(talkConcernLabel("year", new Date(2026, 11, 13)), "2027년");
  assert.equal(talkConcernLabel("year", new Date(2026, 5, 1)), "올해·내년");
  assert.equal(talkConcernLabel("love", new Date(2026, 11, 13)), "인연·결혼");
  const out = buildSajuTalkDynamic({ ...input({ concern: "year" }), concernLabel: "2027년" }, false);
  assert.ok(out.startsWith("[사주톡: 2027년 · "), out.slice(0, 40));
  assert.ok(buildSajuTalkDynamic(input({ concern: "year" }), false).startsWith("[사주톡: 올해·내년 · "));
});

// 2026-12-14 설문·대화 대조 — 옛 사주 상품의 '이 고민 이어가기'는 11-22 사주 상담 종료로 닫혔다. 마무리 지시가 없는 길을 약속하지 않게
test("old_saju_closing_does_not_promise_continue", () => {
  const p = buildSystemMessage({
    saju: { ...saju, temporal },
    sajuProduct: "today_letters",
    concernText: "언제쯤 만날까?",
    assistantTurnsSoFar: 5,
    cumulativeAssistantChars: 3000,
    forceEnd: true,
  }).dynamicPart;
  assert.ok(p.includes("그레이스풀 마무리"));
  for (const gone of ["'이 고민 이어가기'", "기억한 채 다시 이어갈 수"]) assert.ok(!p.includes(gone), gone);
});
