// 사주톡 재료 — 한 상담(readings 행)에서 재료를 다시 만드는 한 곳.
// 채팅 라우트(프롬프트에 넣을 때)와 상담 조회 라우트(화면에 밝힐 수 있는 기둥 목록)가 같이 쓴다 — 계산이 둘로 갈라지지 않게.
import type { DaeunPillar, SajuResult, TemporalLuck } from "../calc.ts";
import { buildTalkMaterial, type TalkMaterial } from "./material.ts";
import { depthFromProduct, isTalkConcern, type SajuTalkConcern } from "./types.ts";
import type { SajuTalkVisit } from "./visit.ts";

/** 사주톡 시작 라우트(app/api/consultations/saju/start)가 저장하는 saju_data 모양 */
export type TalkSajuData = SajuResult & {
  temporal?: TemporalLuck;
  daeun?: DaeunPillar[];
  partner?: { saju: SajuResult; name: string; profileId: string | null };
  talk?: { concern: SajuTalkConcern; birthYear: number; visit: SajuTalkVisit };
};

/**
 * 상담 생성일(KST) 기준으로 재료를 매 턴 다시 계산한다(결정적). 시기 더 짚기를 샀으면(clarifierCount>=1) 한 단계 위 시기 재료.
 * 사주톡 상담이 아니거나 저장된 talk 정보가 없으면 null.
 */
export function readingMaterial(reading: {
  saju_data: unknown;
  saju_product: string | null;
  created_at: string;
  clarifier_count: number | null;
}): TalkMaterial | null {
  const depth = depthFromProduct(reading.saju_product);
  const sajuData = reading.saju_data as TalkSajuData | null;
  if (!depth || !sajuData?.talk || !isTalkConcern(sajuData.talk.concern)) return null;
  return buildTalkMaterial({
    saju: sajuData,
    partner: sajuData.partner?.saju ?? null,
    concern: sajuData.talk.concern,
    depth,
    timingExtra: (reading.clarifier_count ?? 0) >= 1,
    base: new Date(reading.created_at),
    birthYear: sajuData.talk.birthYear,
    daeun: sajuData.daeun ?? null,
  });
}
