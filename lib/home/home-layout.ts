import type { EmotionTag } from "@/lib/emotions";
import type { SajuTalkConcern } from "@/lib/saju/talk/types";
import type { FortuneType } from "@/lib/fortune/types";
import { sajuYearTitle } from "@/lib/saju/talk/entry";

// 고민 상담 탭 배치(설계 2026-12-12-고민-상담-탭-사주톡 §2) — 타로 묶음 · 사주 묶음, 각각 긴 줄 3 + 나란히 2.
// 나란히 칸도 그림·설명을 단 상품 칸(12-13 운영자 C1안) — 설명은 360 폭에서도 한 줄에 들어가게 두 낱말.
export interface HomeTarotItem {
  tag: EmotionTag;
  title: string;
  desc: string | null;
  size: "long" | "half";
}
export interface HomeSajuItem {
  concern: SajuTalkConcern;
  title: string;
  desc: string | null;
  size: "long" | "half";
  /** 칸 그림 — 사주 상품 아이콘을 빌려 쓴다. null = 연도 판 그림(화면이 마운트 뒤 연도로 고른다) */
  icon: FortuneType | null;
}

export const HOME_TAROT_ITEMS: HomeTarotItem[] = [
  { tag: "재회할 수 있을까", title: "재회할 수 있을까", desc: "끝난 줄 알았던 인연, 다시 이어질 흐름", size: "long" },
  { tag: "걔 속마음이 궁금해", title: "걔 속마음이 궁금해", desc: "말 안 한 진짜 마음 · 연락 없는 이유", size: "long" },
  { tag: "썸, 이 관계 어떻게 될까", title: "짝사랑·썸, 이어질까", desc: "그 사람도 날 좋아할까 · 다가가도 될까", size: "long" },
  { tag: "요즘 우리, 예전 같지 않아", title: "요즘 우리", desc: "우리 괜찮을까?", size: "half" },
  { tag: "그냥 별콩이한테 털어놓고 싶어", title: "직접 쓸게", desc: "카드로 털어놓기", size: "half" },
];

export const HOME_SAJU_ITEMS: HomeSajuItem[] = [
  { concern: "love", title: "나 언제, 어떤 사람 만나?", desc: "연애는 언제 · 결혼은 언제 · 어떤 사람과", size: "long", icon: "love_self" },
  { concern: "partner", title: "그 사람이랑 나, 어떻게 될까", desc: "잘 맞는 점, 부딪히는 점 · 재회까지", size: "long", icon: "compat" },
  { concern: "work", title: "일·진로·시험", desc: "합격할지 · 이직할지 · 언제 움직일지", size: "long", icon: "career_timing" },
  { concern: "year", title: "올해·내년 흐름", desc: "달마다 보는 한 해", size: "half", icon: null },
  { concern: "free", title: "직접 쓸게", desc: "내 사주에 묻기", size: "half", icon: "nature_self" },
];

/** 사주 고민 칸 하나 — 홈·사주 고민 적기·결과가 같은 이름·설명·그림을 쓴다 */
export function homeSajuItem(c: SajuTalkConcern): HomeSajuItem {
  return HOME_SAJU_ITEMS.find((i) => i.concern === c)!;
}

/** '올해·내년 흐름' 칸의 화면 이름 — 12·1월(KST)엔 연도로. 구현은 입구 화면과 같은 한 곳(sajuYearTitle) */
export const homeSajuYearTitle = sajuYearTitle;
