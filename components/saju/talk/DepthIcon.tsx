// 사주톡 깊이 그림 — 풀이 고르기 깊이 칸과 보관함 카드가 같은 그림을 쓴다(운영자 12-13).
// "year" 는 그때 파는 연도 띠 그림 — at = 기준 날(보관함은 상담한 날).
import { FortuneIcon } from "@/components/fortune/FortuneIcon";
import { latestOnSaleYear } from "@/lib/fortune/yearly";
import { depthIcon, type SajuTalkConcern, type SajuTalkDepth } from "@/lib/saju/talk/types";

export default function DepthIcon({
  concern,
  depth,
  size,
  at,
}: {
  concern: SajuTalkConcern;
  depth: SajuTalkDepth;
  size: number;
  at?: Date;
}) {
  const icon = depthIcon(concern, depth);
  return icon === "year" ? (
    <FortuneIcon type="saju_2027" year={latestOnSaleYear(at ?? new Date())} size={size} />
  ) : (
    <FortuneIcon type={icon} size={size} />
  );
}
