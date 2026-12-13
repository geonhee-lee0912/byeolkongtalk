"use client";

// 사주톡 인챗 업셀 — '시기 더 짚기' 칩(RECO:saju:timing 마커가 붙은 메시지 바로 아래). 10별 · 대화당 1회.
import { CLARIFIER_COST } from "@/lib/upsell";
import OfferCard from "@/components/reco/OfferCard";
import { timingCopy } from "@/lib/saju/talk/timing-ui";
import type { SajuTalkDepth } from "@/lib/saju/talk/types";
import Icon from "@/components/common/Icon";

export default function TimingChip({
  done,
  depth,
  disabled,
  onTap,
}: {
  /** 이미 산 뒤 — 회색 한 줄, 누를 수 없음 */
  done: boolean;
  depth: SajuTalkDepth;
  disabled?: boolean;
  onTap: () => void;
}) {
  return (
    <OfferCard
      icon={{ node: <Icon name="sparkle" size={22} /> }}
      title={done ? "시기를 더 짚었어" : "시기 더 짚기"}
      badge={`별 ${CLARIFIER_COST}`}
      sub={done ? timingCopy(depth).done : timingCopy(depth).buy}
      onTap={onTap}
      disabled={disabled}
      done={done}
    />
  );
}
