"use client";

// 사주톡 인챗 업셀 — '시기 더 짚기' 칩(RECO:saju:timing 마커가 붙은 메시지 바로 아래). 10별 · 대화당 1회.
import { CLARIFIER_COST } from "@/lib/upsell";
import OfferCard from "@/components/reco/OfferCard";
import Icon from "@/components/common/Icon";

export default function TimingChip({
  done,
  disabled,
  onTap,
}: {
  /** 이미 산 뒤 — 회색 한 줄, 누를 수 없음 */
  done: boolean;
  disabled?: boolean;
  onTap: () => void;
}) {
  return (
    <OfferCard
      icon={{ node: <Icon name="sparkle" size={22} /> }}
      title={done ? "시기를 더 짚었어" : "시기 더 짚기"}
      badge={`별 ${CLARIFIER_COST}`}
      sub={done ? "올해·내년을 달별로 이어서 보고 있어" : "올해·내년을 달별로 더 짚어 줄게"}
      onTap={onTap}
      disabled={disabled}
      done={done}
    />
  );
}
