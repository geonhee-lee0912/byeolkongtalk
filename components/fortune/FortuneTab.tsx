"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  FORTUNE_GRADIENTS,
  FORTUNE_LENGTH_HINT,
  DEFAULT_FORTUNE_CHIP,
  fortuneChips,
  fortuneProductsByCategory,
  yearChipProducts,
  type FortuneCategory,
  type FortuneConfig,
} from "@/lib/fortune/types";
import FortuneGeneratingList from "@/components/fortune/FortuneGeneratingList";
import { FortuneIcon } from "@/components/fortune/FortuneIcon";
import MySajuRow from "@/components/fortune/MySajuRow";
import CategoryChips from "@/components/fortune/CategoryChips";
import { trackUiEvent } from "@/lib/analytics/ui-events";
import SectionMark from "@/components/common/SectionMark";
import Icon from "@/components/common/Icon";

// 사주 운세 탭 본체(app/fortune/page.tsx 가 서버에서 첫 칩·시각을 정해 넘긴다).
// now = 서버 시각(ms). 연도별 판 진열이 날짜로 바뀌어(12-01·01-01) 기기 시계로 계산하면 서버 HTML 과
// 어긋나 화면이 통째로 다시 그려진다(앱 모양 표시까지 풀림) — 목록은 늘 이 시각으로 계산한다.
export default function FortuneTab({
  initialChip = DEFAULT_FORTUNE_CHIP,
  now,
}: {
  initialChip?: FortuneCategory;
  now: number;
}) {
  const [chip, setChip] = useState<FortuneCategory>(initialChip);
  const [monthNum, setMonthNum] = useState<number | null>(null);
  const [showPrevYear, setShowPrevYear] = useState(false);

  // 이번 달 숫자는 클라에서만 계산 (SSR-클라 타임존 월 경계 mismatch 방지)
  useEffect(() => setMonthNum(new Date().getMonth() + 1), []);

  const selectChip = (c: FortuneCategory) => {
    setChip(c);
    trackUiEvent("fortune_chip_clicked", { meta: { category: c } });
  };

  const at = new Date(now);
  // 연도 칩 = 최신 판만 목록에, 12월에 같이 파는 지난 판은 아래 접는 줄로(운영자 12-06)
  const yearChip = chip === "year" ? yearChipProducts(at) : null;
  const items = yearChip ? yearChip.current : fortuneProductsByCategory(chip, at);
  const prevYear = yearChip?.previous ?? [];

  const renderItem = (f: FortuneConfig) => {
    const tagline =
      f.type === "monthly" && monthNum
        ? `${monthNum}월 한 달, 너의 흐름을 미리 짚어줄게`
        : f.tagline;
    const inner = (
      <div
        className={[
          "w-full card flex items-center gap-3.5 transition",
          f.active
            ? "active:scale-[0.99]"
            : "opacity-60 shadow-none",
        ].join(" ")}
      >
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: FORTUNE_GRADIENTS[f.type] }}
        >
          <FortuneIcon type={f.type} year={f.year} size={40} />
        </div>
        <div className="flex-1 min-w-0">
          {/* 좁은 폭에서 긴 상품명이면 가격·분량이 찌그러지지 않고 한 덩어리로 다음 줄로 내려가게. */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-15 font-bold text-eye-purple">{f.label}</span>
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              {f.cost === 0 ? (
                <span className="text-11 font-bold text-sub-warm bg-gold-soft/30 px-1.5 py-0.5 rounded-full">
                  하루 1회 무료
                </span>
              ) : (
                <span className="text-11 font-bold text-accent bg-lilac-soft/60 px-1.5 py-0.5 rounded-full">
                  <Icon name="star" size={14} className="inline align-[-2px] mr-0.5" />{f.cost}
                </span>
              )}
              {FORTUNE_LENGTH_HINT[f.type] && (
                <span className="text-11 font-medium text-text-light">
                  · {FORTUNE_LENGTH_HINT[f.type]}
                </span>
              )}
            </span>
          </div>
          <p className="text-13 text-text-light mt-1 leading-snug line-clamp-2">
            {tagline}
          </p>
        </div>
        {!f.active && (
          <span className="text-11 text-text-light shrink-0">준비 중</span>
        )}
      </div>
    );

    return f.active ? (
      <Link key={f.emotionTag} href={f.href}>
        {inner}
      </Link>
    ) : (
      <div key={f.emotionTag}>{inner}</div>
    );
  };

  return (
    <main className="flex flex-1 flex-col items-center pb-8 w-full animate-fade-in">
      <MySajuRow />

      <FortuneGeneratingList />

      <p className="w-full max-w-md mx-auto px-5 pt-6 text-15 font-bold text-eye-purple flex items-center gap-1.5">
        <SectionMark kind="fortune" /> 어떤 운세가 궁금해?
      </p>
      <CategoryChips chips={fortuneChips(at)} active={chip} onSelect={selectChip} />

      {/* 서브탭↔목록 구분선 — 가로 스크롤바 공간을 처음부터 확보하고 목록과 시각 분리 */}
      <div className="w-full max-w-md mx-auto px-5 mt-1 mb-4">
        <div className="h-px bg-lilac-soft/70" />
      </div>

      <div className="w-full max-w-md mx-auto px-5 flex flex-col gap-3">
        {items.map(renderItem)}
        {prevYear.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setShowPrevYear((v) => !v)}
              aria-expanded={showPrevYear}
              className="w-full text-12 text-text-light py-2 flex items-center justify-center gap-1"
            >
              {prevYear[0].year}년 운세도 12월 31일까지 볼 수 있어
              <Icon name="chev_d" size={14} className={showPrevYear ? "rotate-180 transition-transform" : "transition-transform"} />
            </button>
            {showPrevYear && prevYear.map(renderItem)}
          </>
        )}
      </div>

      <p className="mt-6 text-11 text-text-light text-center px-8 leading-relaxed">
        운세는 정해진 미래가 아니라 흐름과 가능성을 비춰주는 거야.
        <br />
        결과는 보관함에서 다시 볼 수 있어.
      </p>
    </main>
  );
}
