"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { getCard, getCardImagePath } from "@/lib/tarot/cards";
import type { DrawnCard, SpreadType } from "@/lib/tarot/spreads";
import NightPanel from "@/components/consult/NightPanel";

interface Props {
  drawnCards: DrawnCard[];
  spreadType: SpreadType;
  activeIndex?: number | null;
  /** 밤 판 맨 위에 얹는 줄(대화 화면의 고민 한 줄 — 디자인 다듬기 ② /tarot/reading 운영자 C안 11-13). 없으면 예전 그대로 */
  header?: ReactNode;
  /**
   * 대화 화면 크기(디자인 다듬기 ② /tarot/reading 운영자 B안 11-13): 1장 104×164(조금 작게 — 첫 답이 덜 밀림) ·
   * 3장 md · 5~7장 sm · 관계5 sm+md(판 폭을 더 채움). 없으면 예전 크기(우리 사이 카드 줄)
   */
  roomy?: boolean;
}

// 5장(비관계) 3+2 그리드 / 6장 2x3 그리드 / 7장 3+3(+마지막 1장은 중앙 단독 렌더)
const MULTI_ROW_LAYOUTS: Record<number, number[][]> = {
  5: [[0, 1, 2], [3, 4]],
  6: [[0, 1, 2], [3, 4, 5]],
  7: [[0, 1, 2], [3, 4, 5]],
};

export default function CardSpreadView({
  drawnCards,
  spreadType,
  activeIndex = null,
  header,
  roomy = false,
}: Props) {
  const multi = roomy ? "sm" : "xs";
  const inner = (() => {
    if (spreadType === "one_card") {
      return (
        <div className="flex justify-center">
          <CardTile dc={drawnCards[0]} active={true} size={roomy ? "lgB" : "lg"} />
        </div>
      );
    }
    // generic length 분기보다 반드시 먼저 — relationship_5 전용 레이아웃 보존
    if (spreadType === "relationship_5") {
      return (
        <div className="flex items-center justify-center gap-4">
          <div className="grid grid-cols-2 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <CardTile
                key={i}
                dc={drawnCards[i]}
                active={activeIndex === i}
                size={multi}
              />
            ))}
          </div>
          <CardTile dc={drawnCards[4]} active={activeIndex === 4} size={roomy ? "md" : "sm"} />
        </div>
      );
    }
    // 5장(비관계): 3+2 / 6장: 3+3 / 7장: 3+3 + 마지막 1장 중앙 단독(sm)
    const rows = MULTI_ROW_LAYOUTS[drawnCards.length];
    if (rows) {
      return (
        <div className="flex flex-col gap-4 items-center">
          {rows.map((row, rowIdx) => (
            <div key={rowIdx} className="flex items-start justify-center gap-3">
              {row.map((i) => (
                <CardTile
                  key={i}
                  dc={drawnCards[i]}
                  active={activeIndex === i}
                  size={multi}
                />
              ))}
            </div>
          ))}
          {drawnCards.length === 7 && (
            <CardTile dc={drawnCards[6]} active={activeIndex === 6} size="sm" />
          )}
        </div>
      );
    }
    const size = spreadType === "two_card" || roomy ? "md" : "sm";
    return (
      <div className={`flex items-start justify-center ${roomy ? "gap-3" : "gap-5"}`}>
        {drawnCards.map((dc, i) => (
          <CardTile key={i} dc={dc} active={activeIndex === i} size={size} />
        ))}
      </div>
    );
  })();

  return <NightPanel header={header}>{inner}</NightPanel>;
}

const SIZE_MAP = {
  xs: { w: "w-[52px]", h: "h-[80px]", name: "text-11", label: "text-11", gap: "gap-1.5" },
  sm: { w: "w-[64px]", h: "h-[100px]", name: "text-11", label: "text-11", gap: "gap-2" },
  md: { w: "w-[88px]", h: "h-[136px]", name: "text-12", label: "text-11", gap: "gap-2.5" },
  lg: { w: "w-[120px]", h: "h-[188px]", name: "text-14", label: "text-12", gap: "gap-3" },
  lgB: { w: "w-[104px]", h: "h-[164px]", name: "text-14", label: "text-12", gap: "gap-3" },
} as const;

interface CardTileProps {
  dc: DrawnCard;
  active: boolean;
  size: keyof typeof SIZE_MAP;
}

function CardTile({ dc, active, size }: CardTileProps) {
  const card = getCard(dc.card_id);
  if (!card) return null;

  const s = SIZE_MAP[size];
  const directionKr = dc.direction === "upright" ? "정" : "역";

  return (
    <div className={`flex flex-col items-center ${s.gap}`}>
      <span
        className={`${s.label} font-bold tracking-wide transition-colors ${
          active ? "text-gold" : "text-white/70"
        }`}
      >
        {dc.label}
      </span>

      <div
        className={`relative ${s.w} ${s.h} rounded-lg overflow-hidden transition-all duration-500 ${
          active
            ? "ring-2 ring-gold shadow-[0_0_24px_rgba(232,194,106,0.45)]" // design-allow: 카드 뽑기 선택 금빛(의식 연출). 키움(scale)은 뺐다 — 한 장만 커 보여 어색(디자인 다듬기 ② 운영자 11-13)
            : "ring-1 ring-white/15 opacity-[0.95]"
        }`}
      >
        <Image
          src={getCardImagePath(dc.card_id)}
          alt={card.name_kr}
          fill
          sizes="120px"
          className={`object-cover ${dc.direction === "reversed" ? "rotate-180" : ""}`}
        />
      </div>

      <div className="text-center">
        <p
          className={`${s.name} font-bold leading-tight ${
            active ? "text-gold" : "text-white/80"
          }`}
        >
          {card.name_kr}
        </p>
        <p className={`${s.label} ${active ? "text-gold/80" : "text-white/50"}`}>
          {directionKr}
        </p>
      </div>
    </div>
  );
}
