// 사주톡 기본 정의 — 깊이·고민 칸·가격. 이후 모든 사주톡 모듈이 여기서 가져간다.
import { WRAP_THRESHOLDS, type WrapThresholds } from "../../tarot/constants.ts";
import { firstAnswerRange } from "../../tarot/spread-facts.ts";

export type SajuTalkConcern = "love" | "partner" | "work" | "year" | "free";
export type SajuTalkDepth = "light" | "timing" | "deep";
/** `readings.saju_product` 에 저장되는 값. 옛 `SajuProduct` 와 따로 둔다 */
export type SajuTalkProduct = "talk_light" | "talk_timing" | "talk_deep";

const CONCERNS: readonly SajuTalkConcern[] = ["love", "partner", "work", "year", "free"];
const DEPTHS: readonly SajuTalkDepth[] = ["light", "timing", "deep"];

/** 가볍게 15 · 시기까지 25 · 깊게 40 (같은 가격 타로 배열에 맞춤) */
export const SAJU_TALK_PRICE: Record<SajuTalkDepth, number> = { light: 15, timing: 25, deep: 40 };

export function isTalkConcern(v: unknown): v is SajuTalkConcern {
  return typeof v === "string" && (CONCERNS as readonly string[]).includes(v);
}
export function isTalkDepth(v: unknown): v is SajuTalkDepth {
  return typeof v === "string" && (DEPTHS as readonly string[]).includes(v);
}

export function talkProduct(d: SajuTalkDepth): SajuTalkProduct {
  return `talk_${d}`;
}
export function depthFromProduct(p: string | null): SajuTalkDepth | null {
  if (!p || !p.startsWith("talk_")) return null;
  const d = p.slice(5);
  return isTalkDepth(d) ? d : null;
}

const TAG_PREFIX = "saju_talk:";
export function talkEmotionTag(c: SajuTalkConcern): string {
  return `${TAG_PREFIX}${c}`;
}
export function concernFromTag(t: string | null): SajuTalkConcern | null {
  if (!t || !t.startsWith(TAG_PREFIX)) return null;
  const c = t.slice(TAG_PREFIX.length);
  return isTalkConcern(c) ? c : null;
}

// 설계 §6 두 번째 표 — [가볍게, 시기까지, 깊게]
const DEPTH_LABEL: Record<SajuTalkConcern, Record<SajuTalkDepth, string>> = {
  love: { light: "내 인연의 결", timing: "인연 오는 시기까지", deep: "배우자상 · 시기 달력" },
  partner: { light: "지금 관계의 결", timing: "다시 이어질 시기까지", deep: "두 사람 궁합 지도(앞으로 3년)" },
  work: { light: "나에게 맞는 일", timing: "올해·내년 움직일 때", deep: "10년 일의 흐름" },
  year: { light: "한 해 큰 그림", timing: "달별 흐름", deep: "달별 + 3년" },
  free: { light: "가볍게", timing: "시기까지", deep: "깊게" },
};
export function depthLabel(c: SajuTalkConcern, d: SajuTalkDepth): string {
  return DEPTH_LABEL[c][d];
}

/** 대화 길이 = 같은 가격 타로 배열(2장·3장·5장 관계)의 기준 */
export function talkThresholds(d: SajuTalkDepth): WrapThresholds {
  return d === "light"
    ? WRAP_THRESHOLDS.two_card
    : d === "timing"
      ? WRAP_THRESHOLDS.three_card
      : WRAP_THRESHOLDS.relationship_5;
}

const FIRST_ANSWER_CARDS: Record<SajuTalkDepth, number> = { light: 2, timing: 3, deep: 5 };
export function talkFirstAnswerRange(d: SajuTalkDepth): ReturnType<typeof firstAnswerRange> {
  return firstAnswerRange(FIRST_ANSWER_CARDS[d]);
}

/** 시기 더 짚기를 산 직후 화면이 보내는 말 — 채팅 라우트(Task 8)와 화면(Task 10)이 같이 쓴다 */
export const SAJU_TIMING_REQUEST_TEXT = "시기 더 짚어 줘";
