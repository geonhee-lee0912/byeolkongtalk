import { yearTagLabel, type EmotionTag } from "@/lib/emotions";
import { editionConfig, type FortuneConfig, type FortuneType } from "@/lib/fortune/types";
import { kstYearMonth, latestOnSaleYear } from "@/lib/fortune/yearly";

// 홈 1단계 배치(운영자 12-06). 새해 고민은 연도 칸에만 — 여기 목록엔 넣지 않는다.
export const HOME_LOVE_BIG: EmotionTag[] = ["걔 속마음이 궁금해", "재회할 수 있을까"];
export const HOME_LOVE_SMALL: EmotionTag[] = ["언제 연락 올까, 타이밍이 궁금해", "새로운 인연, 언제쯤 올까"];
export const HOME_MORE_TAGS: EmotionTag[] = [
  "썸, 이 관계 어떻게 될까",
  "요즘 우리, 예전 같지 않아",
  "진로·방향이 고민이야",
  "어떤 선택이 맞을지 모르겠어",
  "직장·학교에서 사람이 어려워",
  "그냥 별콩이한테 털어놓고 싶어",
];
export const HOME_SAJU_PICKS: FortuneType[] = ["love_self", "marriage", "compat"];

/** 3열 작은 카드에 들어갈 이름 — 긴 상품 이름만 짧게(운영자가 고른 시안 이름). */
const HOME_SAJU_SHORT: Partial<Record<FortuneType, string>> = { compat: "궁합 분석" };
export function homeSajuName(cfg: FortuneConfig): string {
  return HOME_SAJU_SHORT[cfg.type] ?? cfg.label;
}

/** 신년 광고 착지(스펙 2026-12-07-신년-광고-2027 §1) — `/?focus=year` 로 오면 연도 칸으로 스크롤.
 *  해시(#)가 아닌 질의 파라미터인 이유: Meta 가 붙이는 utm·fbclid 가 해시 뒤로 가면 유입 기록이 빈다. */
export const HOME_YEAR_ID = "year-section";
export function wantsYearFocus(search: string): boolean {
  return new URLSearchParams(search).get("focus") === "year";
}

/** 연도 칸 — 칸은 일 년 내내, NEW 는 12·1월만. */
export function homeYearSection(now: Date): {
  year: number;
  tarotLabel: string;
  showNew: boolean;
  saju: FortuneConfig[];
} {
  const year = latestOnSaleYear(now);
  const { month } = kstYearMonth(now);
  return {
    year,
    tarotLabel: yearTagLabel(now),
    showNew: month === 12 || month === 1,
    saju: [editionConfig("love_year", year, now), editionConfig("saju_full", year, now)],
  };
}
