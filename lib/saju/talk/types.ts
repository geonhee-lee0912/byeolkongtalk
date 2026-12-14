// 사주톡 기본 정의 — 깊이·고민 칸·가격. 이후 모든 사주톡 모듈이 여기서 가져간다.
import { WRAP_THRESHOLDS, type WrapThresholds } from "../../tarot/constants.ts";
import { firstAnswerRange, spreadAmountLine } from "../../tarot/spread-facts.ts";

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
/** 다른 사람 사주로 볼 때 — '나·내'가 든 이름·설명만 '그 사람'으로 바꾼다. 나머지는 원래 이름 그대로(운영자 12-13) */
const OTHER_LABEL: Partial<Record<SajuTalkConcern, Partial<Record<SajuTalkDepth, string>>>> = {
  love: { light: "그 사람 인연의 결" },
  work: { light: "그 사람에게 맞는 일" },
};
const OTHER_DESC: Partial<Record<SajuTalkConcern, Partial<Record<SajuTalkDepth, string>>>> = {
  love: { light: "잘 맞는 사람, 그 사람이 사랑하는 방식" },
  work: { light: "그 사람 강점과 잘 맞는 일하는 방식" },
};

/** subjectIsSelf=false — 내 사주가 아닌 다른 사람 사주로 보는 상담 */
export function depthLabel(c: SajuTalkConcern, d: SajuTalkDepth, subjectIsSelf = true): string {
  return (!subjectIsSelf && OTHER_LABEL[c]?.[d]) || DEPTH_LABEL[c][d];
}

/** 풀이 고르기 깊이 카드의 한 줄 설명 — 이름(depthLabel)이 '무엇'이면 이건 '무엇을 보는지'(타로 스프레드 카드 설명줄과 같은 자리) */
const DEPTH_DESC: Record<SajuTalkConcern, Record<SajuTalkDepth, string>> = {
  love: { light: "나와 잘 맞는 사람, 내가 사랑하는 방식", timing: "인연이 들어오는 해와 달을 짚어 줘", deep: "어떤 사람과 언제 — 앞으로의 달력까지" },
  partner: { light: "잘 맞는 점, 부딪히는 점", timing: "다시 가까워질 해와 달을 짚어 줘", deep: "두 사람 궁합과 앞으로 3년의 흐름" },
  work: { light: "내 강점과 잘 맞는 일하는 방식", timing: "이직·시험, 언제가 좋은지 달까지", deep: "대운으로 보는 일의 큰 그림" },
  year: { light: "한 해의 큰 흐름과 조심할 것", timing: "달마다 짚어 보는 한 해", deep: "달별 흐름에 앞으로 3년까지" },
  free: { light: "고민에 맞춰 짧고 가볍게", timing: "고민에 시기까지 더해서", deep: "고민을 깊고 길게" },
};
export function depthDesc(c: SajuTalkConcern, d: SajuTalkDepth, subjectIsSelf = true): string {
  return (!subjectIsSelf && OTHER_DESC[c]?.[d]) || DEPTH_DESC[c][d];
}

/** 깊이 칸 그림 — 기존 운세 그림(public/icons/fortune) 중 칸 이름에 맞는 것(운영자 12-13).
 *  "year" = 그때 파는 연도 판 그림(띠 — 화면이 FortuneIcon saju_2027 + 연도로 그린다) */
export type DepthIconKey =
  | "love_self" | "love_year" | "marriage"
  | "compat" | "compat_social"
  | "talent_path" | "career_timing" | "life_graph"
  | "monthly" | "daily" | "good_days" | "life_full"
  | "year";
const DEPTH_ICON: Record<SajuTalkConcern, Record<SajuTalkDepth, DepthIconKey>> = {
  love: { light: "love_self", timing: "love_year", deep: "marriage" },
  partner: { light: "compat", timing: "love_year", deep: "compat_social" },
  work: { light: "talent_path", timing: "career_timing", deep: "life_graph" },
  year: { light: "year", timing: "monthly", deep: "life_graph" },
  free: { light: "daily", timing: "good_days", deep: "life_full" },
};
export function depthIcon(c: SajuTalkConcern, d: SajuTalkDepth): DepthIconKey {
  return DEPTH_ICON[c][d];
}

/** 깊이 카드의 분량 줄("첫 풀이 ~N자 · 질문 N번 이상") — 대화 길이 기준이 같은 타로 배열의 말 그대로 */
export function talkAmountLine(d: SajuTalkDepth): string {
  return spreadAmountLine(d === "light" ? "two_card" : d === "timing" ? "three_card" : "relationship_5");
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
