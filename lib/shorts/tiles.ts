// 쇼츠 안내 페이지(/shorts) 칸 목록 — 주 7편 시리즈 분류 하나 = 칸 하나(설계 2026-12-19-쇼츠-시리즈-안내페이지 §3).
// 목적지는 상품 설정·칩 키에서 가져온다(주소를 손으로 적지 않는다). 칸 순서는 월→일 고정 — 쇼츠는
// 지난 영상도 계속 노출돼 "프로필 링크 → ○요일 칸"으로 안내하려면 자리가 움직이면 안 된다.

import { FORTUNE_CONFIG, type FortuneCategory } from "../fortune/types.ts";
import { editionKey, latestOnSaleYear } from "../fortune/yearly.ts";

export type ShortsCategory = "pick_card" | "compat" | "year_table" | "fact_bomb" | "consult" | "fun" | "identity";

export type ShortsTile = {
  category: ShortsCategory;
  /** JS getDay() 값 — 1=월 … 0=일 */
  day: 1 | 2 | 3 | 4 | 5 | 6 | 0;
  dayLabel: string;
  /** 칸 그림 — 이미 있는 상품 아이콘(디자인 규칙상 화면 글자에 이모지를 쓰지 않는다) */
  icon: string;
  name: string;
  blurb: string;
  href: string;
};

const chipHref = (key: FortuneCategory) => `/fortune?chip=${key}`;
const icon = (key: string) => `/icons/fortune/${key}.webp`;
/** 그림이 있는 연간 사주 판(components/fortune/FortuneIcon.tsx HAS_ICON 과 같은 목록) — 없는 판은 대표 그림으로 */
const YEAR_ICONS = ["saju_2027", "saju_2028"];
const yearIcon = (year: number) => {
  const key = editionKey("saju_full", year);
  return icon(YEAR_ICONS.includes(key) ? key : "saju_full");
};

export function shortsTiles(now: Date): ShortsTile[] {
  const year = latestOnSaleYear(now);
  return [
    { category: "pick_card", day: 1, dayLabel: "월", icon: icon("tarot_daily"), name: "카드 고르기", blurb: "그 사람 속마음, 카드로 직접 뽑아봐", href: "/tarot" },
    { category: "compat", day: 2, dayLabel: "화", icon: icon("compat"), name: "띠 궁합", blurb: "우리 둘 궁합, 사주로 자세히", href: FORTUNE_CONFIG.compat.href },
    { category: "year_table", day: 3, dayLabel: "수", icon: yearIcon(year), name: `${year} 운세표`, blurb: "내 돈·연애·일 흐름 미리 보기", href: chipHref("year") },
    { category: "fact_bomb", day: 4, dayLabel: "목", icon: icon("fact_bomb"), name: "팩폭 사주", blurb: "오늘만 솔직하게, 돌직구 사주", href: FORTUNE_CONFIG.fact_bomb.href },
    { category: "consult", day: 5, dayLabel: "금", icon: icon("tarot_counsel"), name: "별콩이랑 상담", blurb: "고민 털어놓고 타로로 같이 보기", href: "/" },
    { category: "fun", day: 6, dayLabel: "토", icon: icon("past_life"), name: "재미 사주", blurb: "전생·성적표·인생 그래프", href: chipHref("fun") },
    { category: "identity", day: 0, dayLabel: "일", icon: icon("nature_self"), name: "타고난 나", blurb: "타고난 기질·재물 그릇·나 사용설명서", href: chipHref("identity") },
  ];
}

/** 한국 시간 기준 요일(0=일) — 손님 폰 시간대와 상관없이 */
export function kstWeekday(now: Date): number {
  return new Date(now.getTime() + 9 * 3600_000).getUTCDay();
}
