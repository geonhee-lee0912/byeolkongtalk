// 사주톡 시기 더 짚기 화면 규칙 — 순수 함수(테스트 가능). 문구는 깊이마다 한 단계 위(페르소나 §더 나오는 것).
import { CLARIFIER_COST, EXTEND_COST } from "../../upsell.ts";
import type { SajuTalkDepth } from "./types.ts";

/** 가볍게 → 올해·내년 흐름, 시기까지 → 앞으로 12달 달별 */
export function timingCopy(depth: SajuTalkDepth): { buy: string; done: string } {
  return depth === "timing"
    ? { buy: "앞으로 12달을 달별로 더 짚어 줄게", done: "앞으로 12달을 달별로 이어서 보고 있어" }
    : { buy: "올해·내년 흐름을 더 짚어 줄게", done: "올해·내년 흐름을 이어서 보고 있어" };
}

export type RechargeFor = "extend" | "timing";

/** 충전 시트 인자 — 가격이 같아도(둘 다 10) 무엇을 사려던 충전인지로 갈라, 충전 뒤 엉뚱한 구매를 이어 묻지 않게 */
export function rechargePlan(purpose: RechargeFor, readingId: string) {
  return purpose === "extend"
    ? { need: EXTEND_COST, pendingUpsell: { readingId, type: "extend" as const } }
    : { need: CLARIFIER_COST, pendingUpsell: undefined };
}
