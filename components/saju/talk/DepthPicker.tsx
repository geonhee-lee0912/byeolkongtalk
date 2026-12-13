"use client";

// 사주톡 풀이 깊이 고르기 — 타로 리딩 방법 카드(SpreadPicker)와 같은 모양(사주톡 타로 흐름 12-13).
// 작은 기둥 2·3·4개 · 이름(고민 칸마다 다름, 설계 §6) · 별 · 분량 줄 · 한 줄 설명. 처음엔 아무것도 안 고른 상태.
import Icon from "@/components/common/Icon";
import {
  SAJU_TALK_PRICE,
  depthDesc,
  depthLabel,
  talkAmountLine,
  type SajuTalkConcern,
  type SajuTalkDepth,
} from "@/lib/saju/talk/types";

const DEPTHS: SajuTalkDepth[] = ["light", "timing", "deep"];
const PILLARS: Record<SajuTalkDepth, number> = { light: 2, timing: 3, deep: 4 };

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
        const n = PILLARS[d];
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
            {/* 작은 기둥 — 타로 카드 미니어처와 같은 밤보라 + 금테 */}
            <div className="flex flex-shrink-0 items-center -space-x-2 w-[58px] justify-center" aria-hidden>
              {Array.from({ length: n }).map((_, i) => (
                <div
                  key={i}
                  className="w-[18px] h-[34px] rounded-lg bg-night border border-gold ring-1 ring-white flex flex-col items-center justify-center gap-1"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-gold/80" />
                  <span className="w-1.5 h-1.5 rounded-full bg-gold/50" />
                </div>
              ))}
            </div>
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
