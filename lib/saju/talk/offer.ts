// 사주톡 대화 중 '시기 더 짚기' 제안 — 서버가 후보 턴을 고르고, 최종 제안 여부는 별콩이가 지시의 기준을 보고 정한다.
// 타로 '한 장 더'(lib/tarot/inchat-offer.ts)와 같은 꼴. 페르소나 설계 '"더 보고 싶다" 경로' ①.
import type { WrapMode } from "../../claude.ts";
import { parseAllRecoMarkers } from "../../reco-utils.ts";
import type { SajuTalkConcern, SajuTalkDepth } from "./types.ts";

export const TIMING_OFFER_MARKER = "[RECO:saju:timing]";

// '나중에 연락할까'·'이번 달 안에'·'몇 주 안에'도 시기 질문이다(2026-12-19 운영 대화). 며칠·몇 주·몇 달은 지난 일(전·째·동안·만에)이면 빼고,
// '지금'·'요즘'은 사연 속에 너무 흔해 넣지 않는다 — 후보가 돼도 제안할지는 별콩이가 지시 기준으로 정한다.
const TIMING_QUESTION_RE =
  /(언제|몇\s*월|몇\s*년|시기|타이밍|올해|내년|나중|조만간|이번\s*달|다음\s*달|(며칠|몇\s*(주|달|개월))(?!\s*(전|째|동안|만에)))/;

/** 이 대화에서 이미 제안했나 — 칩을 띄우는 파서(parseAllRecoMarkers, 대소문자 무시)와 같은 눈으로 센다 */
export function timingOfferedBefore(pastAssistantTexts: string[]): boolean {
  return pastAssistantTexts.some((t) => parseAllRecoMarkers(t).includes("saju:timing"));
}

/** 이 칸·깊이는 달별 흐름을 처음부터 받는다 — 시기 더 짚기를 따로 팔지 않는다(깊게와 같음) */
export function hasTimingFromStart(concern: SajuTalkConcern, depth: SajuTalkDepth): boolean {
  return depth === "deep" || (concern === "year" && depth === "timing");
}

/** 시기 더 짚기 제안 후보 턴 — 깊게는 이미 시기를 다 봤고, 대화당 1회·자유 구간·위기 아님 */
export function isTimingOfferCandidate(i: {
  userText: string;
  depth: SajuTalkDepth;
  concern: SajuTalkConcern;
  clarifierCount: number;
  mode: WrapMode;
  crisis: boolean;
  alreadyOffered: boolean;
}): boolean {
  if (i.depth === "deep") return false;
  if (hasTimingFromStart(i.concern, i.depth)) return false;
  if (i.clarifierCount > 0) return false;
  if (i.mode !== "free") return false;
  if (i.crisis) return false;
  if (i.alreadyOffered) return false;
  return TIMING_QUESTION_RE.test(i.userText);
}

/** 더 짚으면 열리는 것 — 깊이마다 한 단계 위 */
const OPENS: Record<Exclude<SajuTalkDepth, "deep">, string> = {
  light: "올해·내년 흐름",
  timing: "앞으로 12달 달별 흐름",
};

/** 후보 턴에만 붙는 지시 — 타로 TAROT_CLARIFIER_OFFER_GUIDE(lib/claude.ts)와 같은 꼴 */
export function timingOfferGuide(depth: SajuTalkDepth): string {
  if (depth === "deep") return "";
  return `\n\n## 이번 턴: '시기 더 짚기' 제안 판단\n\n- 위 [시기]·[이 고민에서 볼 자리]로 답할 수 있는 질문(이미 짚은 흐름 확인, 받은 범위 안의 시기)이면 **제안하지 마**.\n- 받은 재료보다 자세한 시기(몇 월쯤·언제쯤 같은)를 물었으면: 받은 재료로 먼저 방향 있는 답 → '시기를 더 짚어 보면 이 부분이 더 보이고, 지금 얘기를 이어가도 된다'는 뜻의 평서문 한 문장으로 끝(질문 덧붙이지 마 — \`턴 마무리 상태\`가 \`질문\`이어도) → **맨 끝에 ${TIMING_OFFER_MARKER} 마커를 단독 줄로**. 제안하지 않는 턴은 \`턴 마무리 상태\`대로.\n- 시기를 더 짚으면 열리는 것: ${OPENS[depth]}.\n- 별·가격·결제 언급 금지, 불안을 자극해서 권하지 마. 이 대화에서 이미 제안했다면 다시 하지 마.`;
}
