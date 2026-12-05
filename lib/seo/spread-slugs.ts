// lib/seo/spread-slugs.ts — SpreadType ↔ SEO 슬러그 (순수)
import { SPREAD_INFO, type SpreadType } from "@/lib/tarot/spreads";
import type { EmotionTag } from "@/lib/emotions";

export function buildSpreadSlug(type: SpreadType): string {
  return type.replace(/_/g, "-");
}

const SLUG_TO_SPREAD = new Map(
  (Object.keys(SPREAD_INFO) as SpreadType[]).map((t) => [buildSpreadSlug(t), t])
);

export function findSpreadBySlug(slug: string): SpreadType | undefined {
  return SLUG_TO_SPREAD.get(slug);
}

export function getAllSpreadSlugs(): string[] {
  return [...SLUG_TO_SPREAD.keys()];
}

/**
 * 스프레드 → 대표 고민 태그(상담 칸·다음 칸이 이 고민으로 잇는다). TAG_SPREADS(lib/tarot/spreads.ts) 역인덱싱 결과 —
 * 각 스프레드가 어느 태그의 시그니처 배열(그 태그 목록 index 3·4)인지로 정했다.
 * one/two/three 카드는 10개 태그 전부에 공용으로 들어가므로 중립 태그로 보낸다.
 */
export const SPREAD_TAG: Record<SpreadType, EmotionTag> = {
  one_card: "그냥 별콩이한테 털어놓고 싶어",
  two_card: "그냥 별콩이한테 털어놓고 싶어",
  three_card: "그냥 별콩이한테 털어놓고 싶어",
  relationship_5: "썸, 이 관계 어떻게 될까",
  deep_feelings_5: "걔 속마음이 궁금해",
  reunion_5: "재회할 수 있을까",
  reunion_deep_7: "재회할 수 있을까",
  potential_7: "썸, 이 관계 어떻게 될까",
  checkin_6: "요즘 우리, 예전 같지 않아",
  stay_or_go_6: "요즘 우리, 예전 같지 않아",
  new_love_5: "새로운 인연, 언제쯤 올까",
  readiness_6: "새로운 인연, 언제쯤 올까",
  healing_6: "그냥 별콩이한테 털어놓고 싶어",
  chakra_7: "그냥 별콩이한테 털어놓고 싶어",
};
