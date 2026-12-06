import Image from "next/image";
import {
  type FortuneType,
  fortuneConfigFromTag,
} from "@/lib/fortune/types";
import { fortuneArtKey } from "@/lib/fortune/hero";

// 아이콘 webp 가 있는 운세 종류 (public/icons/fortune/*.webp).
// 진열되는 종은 전부 보유. 진열 빠진 tarot_* 는 타로 공용 그림(스펙 2026-11-09 §2.1).
const HAS_ICON: readonly string[] = [
  // 기존 세트
  "compat",
  "compat_social",
  "saju_full",
  "saju_2027",
  "saju_2028", // 연간 사주 분석 판별 띠 그림(lib/fortune/hero.ts fortuneArtKey)
  "monthly",
  "good_days",
  "daily",
  // 신규 사주 라인업 15종 (2026-08-30, 마법 도구함 오브제 컨셉)
  "love_self",
  "love_year",
  "marriage",
  "nature_self",
  "talent_path",
  "user_manual",
  "element_balance",
  "life_full",
  "fact_bomb",
  "past_life",
  "saju_report_card",
  "life_graph",
  "wealth_vessel",
  "wealth_year",
  "career_timing",
];

/** 운세 종류 아이콘 — 전 지면 공통. 이모지는 쓰지 않는다.
 *  year = 연도별 판의 판 연도(연간 사주 분석은 해마다 띠 그림이 다르다 — fortuneArtKey). */
export function FortuneIcon({
  type,
  year,
  size,
  className,
}: {
  type: FortuneType | null;
  year?: number;
  size: number;
  className?: string;
}) {
  const key = fortuneArtKey(type, year);
  const src = !type
    ? "/icons/fortune/tarot_counsel.webp"
    : key && HAS_ICON.includes(key)
      ? `/icons/fortune/${key}.webp`
      : "/icons/fortune/tarot_daily.webp";
  return <Image src={src} alt="" width={size} height={size} className={className ?? "object-contain"} />;
}

/** emotion_tag 센티넬로부터 아이콘 렌더 (보관함·생성목록 등에서 사용). */
export function FortuneIconByTag({
  emotionTag,
  size,
  className,
}: {
  emotionTag: string | null | undefined;
  size: number;
  className?: string;
}) {
  const cfg = fortuneConfigFromTag(emotionTag);
  return (
    <FortuneIcon
      type={cfg?.type ?? null}
      year={cfg?.year}
      size={size}
      className={className}
    />
  );
}
