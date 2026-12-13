import Image from "next/image";
import { useEffect, useState } from "react";
import { EMOTION_OPTIONS, EMOTION_GRADIENTS, type EmotionOption, type EmotionTag } from "@/lib/emotions";
import type { FortuneType } from "@/lib/fortune/types";
import type { SajuTalkConcern } from "@/lib/saju/talk/types";
import { HOME_SAJU_ITEMS, HOME_TAROT_ITEMS, homeSajuYearTitle } from "@/lib/home/home-layout";
import { FortuneIcon } from "@/components/fortune/FortuneIcon";
import { latestOnSaleYear } from "@/lib/fortune/yearly";

export type HomeSection = "tarot" | "saju";

const byTag = (tag: EmotionTag): EmotionOption => EMOTION_OPTIONS.find((o) => o.tag === tag)!;

/** 사주 칸 그림 — 사주 상품 아이콘을 빌려 쓴다. 올해·내년 칸은 연도 판 그림이라 따로(마운트 뒤 연도로) */
const SAJU_ICON: Partial<Record<SajuTalkConcern, FortuneType>> = {
  love: "love_self",
  partner: "compat",
  work: "career_timing",
  free: "nature_self",
};

/** 묶음 제목 — 앞 그림은 상품 그림을 빌려 쓴다(이모지 대신, 12-13 운영자) */
function Title({ children, icon, tag }: { children: string; icon: string; tag?: string }) {
  return (
    <div className="flex items-center justify-between mb-3 px-1">
      <p className="text-15 text-eye-purple font-bold flex items-center gap-1.5">
        <Image src={icon} alt="" width={24} height={24} className="object-contain flex-shrink-0" />
        {children}
      </p>
      {tag && <span className="text-11 font-bold text-accent bg-lilac-soft/60 px-2 py-0.5 rounded-full">{tag}</span>}
    </div>
  );
}

function LongRow({ icon, title, desc, onClick }: { icon: React.ReactNode; title: string; desc: string | null; onClick: () => void }) {
  return (
    <button onClick={onClick} className="bg-white rounded-2xl shadow-card p-3.5 flex items-center gap-3 transition-all text-left group">
      {icon}
      <div className="flex-1 min-w-0">
        <p className="font-bold text-eye-purple text-14 leading-tight">{title}</p>
        {desc && <p className="text-12 text-text-light mt-0.5 truncate">{desc}</p>}
      </div>
    </button>
  );
}

/** 나란히 칸 — 긴 줄을 반으로 줄인 상품 칸(그림 옆 · 이름 · 설명 한 줄). 설명은 짧게 둬서 360 폭에서도 안 잘린다 */
function HalfCell({ icon, title, desc, onClick }: { icon: React.ReactNode; title: string; desc: string | null; onClick: () => void }) {
  return (
    <button onClick={onClick} className="bg-white rounded-2xl shadow-card px-2 py-2.5 flex items-center gap-2 min-w-0 transition-all text-left group">
      {icon}
      <div className="flex-1 min-w-0">
        <p className="font-bold text-eye-purple text-14 leading-tight truncate">{title}</p>
        {desc && <p className="text-11 text-text-light mt-0.5 truncate">{desc}</p>}
      </div>
    </button>
  );
}

/** 고민 상담 탭(설계 2026-12-12-고민-상담-탭-사주톡 §2) — 타로로 털어놓기 · 사주로 털어놓기.
 *  머리줄·배너·바닥 정보는 page 가 맡는다. */
export default function HomeFeed({
  onSelectTarot,
  onSelectSaju,
}: {
  onSelectTarot: (tag: EmotionTag, section: HomeSection) => void;
  onSelectSaju: (concern: SajuTalkConcern) => void;
}) {
  // '올해·내년 흐름' 이름은 날짜에 따라 바뀐다 — 홈은 빌드 때 HTML 을 미리 만들어서, 마운트 뒤에 맞춘다(하이드레이션 불일치 방지)
  const [yearTitle, setYearTitle] = useState<string | null>(null);
  const [yearArt, setYearArt] = useState<number | null>(null);
  useEffect(() => {
    const now = new Date();
    setYearTitle(homeSajuYearTitle(now));
    setYearArt(latestOnSaleYear(now));
  }, []);

  const tarotLong = HOME_TAROT_ITEMS.filter((i) => i.size === "long");
  const tarotHalf = HOME_TAROT_ITEMS.filter((i) => i.size === "half");
  const sajuLong = HOME_SAJU_ITEMS.filter((i) => i.size === "long");
  const sajuHalf = HOME_SAJU_ITEMS.filter((i) => i.size === "half");

  return (
    <>
      {/* ━━━ 타로 카드로 고민 털어놓기 ━━━ */}
      {/* design-allow: 묶음 제목 이모지는 운영자가 시안에서 고른 것(설계 §2) */}
      <Title icon="/icons/fortune/tarot_counsel.webp">타로 카드로 고민 털어놓기</Title>
      <div className="flex flex-col gap-2.5 mb-2.5">
        {tarotLong.map((item) => {
          const option = byTag(item.tag);
          return (
            <LongRow
              key={item.tag}
              title={item.title}
              desc={item.desc}
              onClick={() => onSelectTarot(item.tag, "tarot")}
              icon={
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden"
                  style={{ background: EMOTION_GRADIENTS[item.tag] }}
                >
                  <Image src={option.icon} alt="" width={36} height={36} className="object-contain group-hover:scale-110 transition-transform" />
                </div>
              }
            />
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-2.5 mb-7">
        {tarotHalf.map((item) => (
          <HalfCell
            key={item.tag}
            title={item.title}
            desc={item.desc}
            onClick={() => onSelectTarot(item.tag, "tarot")}
            icon={
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden"
                style={{ background: EMOTION_GRADIENTS[item.tag] }}
              >
                <Image src={byTag(item.tag).icon} alt="" width={30} height={30} className="object-contain group-hover:scale-110 transition-transform" />
              </div>
            }
          />
        ))}
      </div>

      {/* ━━━ 사주로 고민 털어놓기 ━━━ */}
      {/* design-allow: 묶음 제목 이모지는 운영자가 시안에서 고른 것(설계 §2) */}
      <Title icon="/icons/fortune/daily.webp" tag="NEW">사주로 고민 털어놓기</Title>
      <div className="flex flex-col gap-2.5 mb-2.5">
        {sajuLong.map((item) => (
          <LongRow
            key={item.concern}
            title={item.title}
            desc={item.desc}
            onClick={() => onSelectSaju(item.concern)}
            icon={
              <div className="w-12 h-12 rounded-xl bg-lilac-soft flex items-center justify-center flex-shrink-0 overflow-hidden">
                <FortuneIcon type={SAJU_ICON[item.concern] ?? null} size={40} />
              </div>
            }
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2.5 mb-3">
        {sajuHalf.map((item) => (
          <HalfCell
            key={item.concern}
            title={item.concern === "year" ? (yearTitle ?? item.title) : item.title}
            desc={item.desc}
            onClick={() => onSelectSaju(item.concern)}
            icon={
              <div className="w-9 h-9 rounded-xl bg-lilac-soft flex items-center justify-center flex-shrink-0 overflow-hidden">
                {item.concern === "year" ? (
                  // 연도 판 그림 — 마운트 전엔 비워 둔다(빌드 때 연도와 지금 연도가 다를 수 있다)
                  yearArt != null && <FortuneIcon type="saju_2027" year={yearArt} size={30} />
                ) : (
                  <FortuneIcon type={SAJU_ICON[item.concern] ?? null} size={30} />
                )}
              </div>
            }
          />
        ))}
      </div>
    </>
  );
}
