"use client";

// 사주 운세(2탭) 카테고리 필터 칩. 순수 프레젠테이션 — 상태·계측은 부모(page)가 가진다.
import type { FortuneCategory } from "@/lib/fortune/types";

interface Props {
  /** fortuneChips(진열 시각) — 연도 칩 이름이 날짜로 바뀌어 부모가 서버 시각으로 계산해 넘긴다 */
  chips: { key: FortuneCategory; label: string }[];
  active: FortuneCategory;
  onSelect: (cat: FortuneCategory) => void;
}

export default function CategoryChips({ chips, active, onSelect }: Props) {
  return (
    <div className="w-full max-w-md mx-auto flex gap-2 px-5 pt-3 pb-2 overflow-x-auto scrollbar-hover-x">
      {chips.map((chip) => {
        const on = chip.key === active;
        return (
          <button
            key={chip.key}
            type="button"
            onClick={() => onSelect(chip.key)}
            aria-pressed={on}
            className={
              on
                ? "shrink-0 text-13 font-bold px-4 py-1.5 rounded-full bg-accent text-white transition"
                : chip.key === "year"
                  ? // 연도 칩은 안 눌린 때도 금색 — 다른 칩을 보다가도 새해 상품 칸이 눈에 띄게(운영자 12-06 시안)
                    "shrink-0 text-13 font-bold px-4 py-1.5 rounded-full bg-gold-wash border border-gold-soft text-sub-warm transition"
                  : "shrink-0 text-13 font-bold px-4 py-1.5 rounded-full bg-white border border-lilac-soft text-text-light transition"
            }
          >
            {chip.label}
          </button>
        );
      })}
    </div>
  );
}
