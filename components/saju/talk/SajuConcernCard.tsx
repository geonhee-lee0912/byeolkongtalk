"use client";

// 사주톡 고민 칸 — 그림·이름·설명. 원천은 홈 칸(lib/home/home-layout) 하나: 홈에서 누른 칸이 그대로 따라온 모양(타로 고민 적기 카드와 같다).
import { FortuneIcon } from "@/components/fortune/FortuneIcon";
import { homeSajuItem } from "@/lib/home/home-layout";
import { sajuYearTitle } from "@/lib/saju/talk/entry";
import { latestOnSaleYear } from "@/lib/fortune/yearly";
import type { SajuTalkConcern } from "@/lib/saju/talk/types";

/** 칸 그림 — 올해·내년 칸은 그때 파는 연도 판 그림. at = 기준 날(결과 화면은 상담한 날) */
export function SajuConcernIcon({ concern, size, at }: { concern: SajuTalkConcern; size: number; at?: Date }) {
  const item = homeSajuItem(concern);
  if (item.icon == null) return <FortuneIcon type="saju_2027" year={latestOnSaleYear(at ?? new Date())} size={size} />;
  return <FortuneIcon type={item.icon} size={size} />;
}

/** 칸 이름 — 올해·내년 칸은 12·1월이면 연도로 */
export function sajuConcernTitle(concern: SajuTalkConcern, at: Date): string {
  return concern === "year" ? sajuYearTitle(at) : homeSajuItem(concern).title;
}

export default function SajuConcernCard({ concern }: { concern: SajuTalkConcern }) {
  const now = new Date();
  return (
    <div className="card w-full flex items-center gap-3 p-3">
      <span className="w-12 h-12 rounded-xl bg-lilac-soft flex items-center justify-center overflow-hidden flex-shrink-0" aria-hidden>
        <SajuConcernIcon concern={concern} size={36} at={now} />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block font-bold text-eye-purple text-15 leading-snug">{sajuConcernTitle(concern, now)}</span>
        <span className="block text-12 text-text-light mt-0.5 leading-snug">{homeSajuItem(concern).desc}</span>
      </span>
    </div>
  );
}
