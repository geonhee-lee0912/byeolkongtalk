"use client";

// 사주톡 깊이 고르기 — 세 줄(가볍게 · 시기까지 · 깊게). 이름은 고민 칸마다 다르게(설계 §6), 가격은 SAJU_TALK_PRICE.
import Icon from "@/components/common/Icon";
import { SAJU_TALK_PRICE, depthLabel, type SajuTalkConcern, type SajuTalkDepth } from "@/lib/saju/talk/types";

const DEPTHS: SajuTalkDepth[] = ["light", "timing", "deep"];

export default function DepthPicker({
  concern,
  value,
  onChange,
  disabled,
}: {
  concern: SajuTalkConcern;
  value: SajuTalkDepth;
  onChange: (d: SajuTalkDepth) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label="얼마나 깊이 볼까" className="flex flex-col gap-2">
      {DEPTHS.map((d) => {
        const on = value === d;
        return (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(d)}
            className={`card p-3.5 flex items-center justify-between gap-3 text-left transition disabled:opacity-60 ${
              on ? "outline-2 outline-accent -outline-offset-2" : ""
            }`}
          >
            <span className="text-14 font-bold text-eye-purple">{depthLabel(concern, d)}</span>
            <span className="shrink-0 text-13 font-bold text-eye-purple tabular-nums">
              <Icon name="star" size={14} className="inline align-[-2px] mr-0.5" />
              {SAJU_TALK_PRICE[d]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
