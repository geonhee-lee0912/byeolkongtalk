// 쇼츠 안내 페이지(/shorts) 칸 목록 — 영상 시리즈 하나 = 칸 하나. 연애 시리즈(20대 릴스) 위, 사주 시리즈(쇼츠) 아래.
// 요일로 안내하지 않는다 — 쇼츠는 지난 영상도 계속 노출되고, 시리즈가 요일에 묶이지 않는다(운영자 01-02).
// 목적지는 상품 설정·칩 키에서 가져온다(주소를 손으로 적지 않는다).

import { FORTUNE_CONFIG, editionConfig, type FortuneCategory } from "../fortune/types.ts";
import { editionKey, latestOnSaleYear } from "../fortune/yearly.ts";

export type ShortsCategory =
  | "pick_card"
  | "yes_no"
  | "month_love"
  | "compat"
  | "year_table"
  | "fact_bomb"
  | "fun"
  | "wealth";

export type ShortsGroup = "love" | "saju";

export type ShortsTile = {
  /** ui_events shorts_tile_clicked 의 meta.category — 주간 보고 칸별 표의 키. 바꾸면 지난 주와 이어지지 않는다 */
  category: ShortsCategory;
  group: ShortsGroup;
  /** 칸 그림 — 이미 있는 상품 아이콘(디자인 규칙상 화면 글자에 이모지를 쓰지 않는다) */
  icon: string;
  name: string;
  blurb: string;
  href: string;
};

export const SHORTS_GROUP_LABEL: Record<ShortsGroup, string> = { love: "연애 시리즈", saju: "사주 시리즈" };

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
  const ed = (base: "love_year" | "wealth_year" | "saju_full") => editionConfig(base, year, now).href;
  return [
    { category: "pick_card", group: "love", icon: icon("tarot_daily"), name: "카드 고르기", blurb: "그 사람 속마음, 카드로 직접 뽑아봐", href: "/tarot" },
    // 연애운 타로(tarot_love)는 판매 중이 아니라 고민 상담(타로톡)으로 — 별콩이한테 그 질문을 그대로 물어본다
    { category: "yes_no", group: "love", icon: icon("tarot_counsel"), name: "있다 vs 없다", blurb: "궁금한 그 질문, 별콩이랑 타로로 물어봐", href: "/" },
    { category: "month_love", group: "love", icon: icon("love_year"), name: "태어난 달 연애운", blurb: `내 사주로 보는 ${year}년 연애 흐름`, href: ed("love_year") },
    { category: "compat", group: "love", icon: icon("compat"), name: "띠 궁합", blurb: "우리 둘 궁합, 사주로 자세히", href: FORTUNE_CONFIG.compat.href },
    { category: "year_table", group: "saju", icon: yearIcon(year), name: `${year} 운세표`, blurb: "내 돈·연애·일 흐름 미리 보기", href: ed("saju_full") },
    { category: "fact_bomb", group: "saju", icon: icon("fact_bomb"), name: "조심할 것", blurb: "돌려 말하지 않는 팩폭 사주", href: FORTUNE_CONFIG.fact_bomb.href },
    { category: "fun", group: "saju", icon: icon("past_life"), name: "재미 사주", blurb: "전생·성적표·인생 그래프", href: chipHref("fun") },
    { category: "wealth", group: "saju", icon: icon("wealth_year"), name: "재물운", blurb: `내 사주로 보는 ${year}년 돈 흐름`, href: ed("wealth_year") },
  ];
}
