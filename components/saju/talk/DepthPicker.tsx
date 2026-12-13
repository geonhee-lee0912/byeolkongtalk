"use client";

// 사주톡 풀이 깊이 고르기 — 타로 리딩 방법 카드(SpreadPicker)와 같은 모양(사주톡 타로 흐름 12-13).
// 그림(고민·깊이마다 — depthIcon, 운영자 12-13) · 이름(고민 칸마다 다름, 설계 §6) · 별 · 분량 줄 · 한 줄 설명. 처음엔 아무것도 안 고른 상태.
import Icon from "@/components/common/Icon";
import { FortuneIcon } from "@/components/fortune/FortuneIcon";
import { latestOnSaleYear } from "@/lib/fortune/yearly";
import {
  SAJU_TALK_PRICE,
  depthDesc,
  depthIcon,
  depthLabel,
  talkAmountLine,
  type SajuTalkConcern,
  type SajuTalkDepth,
} from "@/lib/saju/talk/types";

const DEPTHS: SajuTalkDepth[] = ["light", "timing", "deep"];

export default function DepthPicker({
  concern,
  value,
  onChange,
  disabled,
  subjectIsSelf = true,
}: {
  concern: SajuTalkConcern;
  /** 다른 사람 사주로 볼 때 false — '나에게 맞는 일'을 '그 사람에게 맞는 일'로 */
  subjectIsSelf?: boolean;
  value: SajuTalkDepth | null;
  onChange: (d: SajuTalkDepth) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label="풀이 깊이 고르기" className="flex flex-col gap-2.5">
      {DEPTHS.map((d) => {
        const on = value === d;
        const icon = depthIcon(concern, d);
        return (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(d)}
            className={`card flex items-center gap-3.5 text-left transition-all disabled:opacity-60 ${
              on ? "border-2 border-accent ring-3 ring-accent/15" : "border border-lilac-soft"
            }`}
          >
            {/* 칸 그림 — 고민 칸 그림과 같은 연보라 상자 */}
            <span className="w-14 h-14 rounded-xl bg-lilac-soft flex items-center justify-center overflow-hidden flex-shrink-0" aria-hidden>
              {icon === "year" ? (
                <FortuneIcon type="saju_2027" year={latestOnSaleYear(new Date())} size={44} />
              ) : (
                <FortuneIcon type={icon} size={44} />
              )}
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 mb-1">
                <span className="text-15 font-extrabold text-eye-purple whitespace-nowrap">{depthLabel(concern, d, subjectIsSelf)}</span>
                <span className="text-11 font-bold text-text-light whitespace-nowrap">
                  <Icon name="star" size={14} className="inline align-[-2px] mr-0.5" />
                  {SAJU_TALK_PRICE[d]}별
                </span>
              </div>
              <p className="text-11 font-medium text-eye-purple/85 mb-1">{talkAmountLine(d)}</p>
              <p className="text-12 text-text-light leading-snug">{depthDesc(concern, d, subjectIsSelf)}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
