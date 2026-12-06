import FortuneTab from "@/components/fortune/FortuneTab";
import { DEFAULT_FORTUNE_CHIP, parseFortuneChip } from "@/lib/fortune/types";

// 사주 운세 탭. 첫 칩(?chip= — 광고 착지)과 진열 기준 시각을 서버가 정해 넘긴다 —
// 연도별 판 진열이 날짜로 바뀌니 기기 시계 말고 서버 시각 하나로 계산해야 화면이 어긋나지 않는다.
export default async function FortunePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const initialChip = parseFortuneChip((await searchParams).chip) ?? DEFAULT_FORTUNE_CHIP;
  return <FortuneTab initialChip={initialChip} now={Date.now()} />;
}
