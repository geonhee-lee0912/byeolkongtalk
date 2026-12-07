import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import {
  EMOTION_OPTIONS,
  EMOTION_GRADIENTS,
  EMOTION_SHORT_LABELS,
  YEAR_TAG,
  type EmotionOption,
  type EmotionTag,
} from "@/lib/emotions";
import {
  currentFortuneConfig,
  fortuneProductKey,
  type FortuneConfig,
} from "@/lib/fortune/types";
import { HOME_LOVE_BIG, HOME_LOVE_SMALL, HOME_MORE_TAGS, HOME_SAJU_PICKS, HOME_YEAR_ID, homeSajuName, homeYearSection, wantsYearFocus } from "@/lib/home/home-layout";
import { trackUiEvent } from "@/lib/analytics/ui-events";
import SectionMark, { type SectionMarkKind } from "@/components/common/SectionMark";
import Icon from "@/components/common/Icon";
import { FortuneIcon } from "@/components/fortune/FortuneIcon";

export type HomeSection = "love" | "more" | "year";

const byTag = (tag: EmotionTag): EmotionOption => EMOTION_OPTIONS.find((o) => o.tag === tag)!;
const shortLabel = (tag: EmotionTag) => EMOTION_SHORT_LABELS[tag] ?? tag;

function Title({ kind, children, tag, right }: { kind: SectionMarkKind; children: ReactNode; tag?: string; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-3 px-1">
      <p className="text-15 text-eye-purple font-bold flex items-center gap-1.5">
        <SectionMark kind={kind} /> {children}
      </p>
      {tag && <span className="text-11 font-bold text-accent bg-lilac-soft/60 px-2 py-0.5 rounded-full">{tag}</span>}
      {right}
    </div>
  );
}

function Stars({ cost }: { cost: number }) {
  return (
    <>
      <Icon name="star" size={14} className="inline align-[-2px] mr-0.5" />
      {cost}
    </>
  );
}

/** 홈 1단계(운영자 12-06, 스펙 2026-12-06-홈-1단계-2027년-고민 §4).
 *  연애 고민 → {연도} 운세 → 매일 무료로 → 사주로도 볼 수 있어 → 이런 고민도 있어.
 *  byeolmaru: 첫 화면의 별마루 카드(도달 신호·클릭 기록 포함)를 그대로 받는다. */
export default function HomeFeed({
  onSelect,
  byeolmaru,
}: {
  onSelect: (tag: EmotionTag, section: HomeSection) => void;
  byeolmaru: ReactNode;
}) {
  // 연도 칸은 마운트 뒤에 그린다 — 홈은 빌드 때 HTML 을 미리 만들어서, 그 자리에서 날짜를 보면
  // 12/1·2/1 경계를 넘긴 배포에서 서버 HTML(지난 연도)과 하이드레이션이 어긋난다(12-06 리뷰).
  const [year, setYear] = useState<ReturnType<typeof homeYearSection> | null>(null);
  useEffect(() => setYear(homeYearSection(new Date())), []);
  // 신년 광고 착지 — 연도 칸이 그려진 뒤 한 번 그 칸으로(스펙 2026-12-07-신년-광고-2027 §1)
  // 첫 방문은 글꼴·그림이 늦게 떠 위 내용이 늘어나며 칸이 밀린다(12-07 실측 129px) — 손대기 전 3초 동안은 다시 맞춘다.
  useEffect(() => {
    if (!year || !wantsYearFocus(window.location.search)) return;
    const el = document.getElementById(HOME_YEAR_ID);
    if (!el) return;
    el.scrollIntoView();
    const ro = new ResizeObserver(() => el.scrollIntoView());
    ro.observe(document.body);
    const userEvents = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    const stop = () => {
      ro.disconnect();
      for (const ev of userEvents) window.removeEventListener(ev, stop);
    };
    for (const ev of userEvents) window.addEventListener(ev, stop, { passive: true });
    const timer = setTimeout(stop, 3000);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [year]);
  const picks = HOME_SAJU_PICKS.map((t) => currentFortuneConfig(t));
  const sajuClick = (cfg: FortuneConfig, section: "year" | "picks") => () =>
    trackUiEvent("home_saju_clicked", { meta: { type: fortuneProductKey(cfg), section } });

  return (
    <>
      {/* ━━━ 연애 고민 ━━━ */}
      <Title kind="love" tag="타로 상담">연애 고민</Title>
      <div className="flex flex-col gap-2.5 mb-3">
        {HOME_LOVE_BIG.map(byTag).map((option) => (
          <button
            key={option.tag}
            onClick={() => onSelect(option.tag, "love")}
            className="bg-white rounded-2xl shadow-card p-3.5 flex items-center gap-3 transition-all text-left group"
          >
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden"
              style={{ background: EMOTION_GRADIENTS[option.tag] }}
            >
              <Image src={option.icon} alt="" width={36} height={36} className="object-contain group-hover:scale-110 transition-transform" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-eye-purple text-14 leading-tight">{option.tag}</p>
              <p className="text-12 text-text-light mt-0.5 truncate">{option.description}</p>
            </div>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2.5 mb-6">
        {HOME_LOVE_SMALL.map(byTag).map((option) => (
          <button
            key={option.tag}
            onClick={() => onSelect(option.tag, "love")}
            className="bg-white rounded-2xl shadow-card p-3 flex items-center gap-2.5 transition-all text-left group"
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden"
              style={{ background: EMOTION_GRADIENTS[option.tag] }}
            >
              <Image src={option.icon} alt="" width={32} height={32} className="object-contain group-hover:scale-110 transition-transform" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-eye-purple text-14 leading-tight truncate">{shortLabel(option.tag)}</p>
              <p className="mt-[3px] text-11 font-bold text-accent truncate">
                #{option.hashtags[0]}
                {option.hashtags[1] ? ` · ${option.hashtags[1]}` : ""}
              </p>
            </div>
          </button>
        ))}
      </div>

      {/* ━━━ {연도} 운세 — 칸은 일 년 내내, NEW 는 12·1월만 ━━━ */}
      {year && (
        <section id={HOME_YEAR_ID} className="scroll-mt-14">
          <Title kind="calendar">{year.year}년 운세</Title>
          <button
            onClick={() => onSelect(YEAR_TAG, "year")}
            className="w-full mb-2.5 rounded-2xl p-4 flex items-center gap-3.5 shadow-card bg-gold-wash text-left"
          >
            <div className="flex-1 min-w-0">
              <p className="text-11 font-bold text-accent">{year.showNew ? "NEW · 타로 상담" : "타로 상담"}</p>
              <p className="mt-1 text-17 font-bold text-eye-purple leading-snug break-keep">{year.tarotLabel}</p>
              <p className="mt-0.5 text-12 text-text-light">새해 흐름을 카드로 미리 봐</p>
            </div>
            <Image src={byTag(YEAR_TAG).icon} alt="" width={64} height={64} className="object-contain shrink-0" />
          </button>
          <div className="flex flex-col gap-2.5 mb-6">
            {year.saju.map((cfg) => (
              <Link
                key={cfg.emotionTag}
                href={cfg.href}
                onClick={sajuClick(cfg, "year")}
                className="bg-white rounded-2xl shadow-card p-3.5 flex items-center gap-3"
              >
                <div className="w-12 h-12 rounded-xl bg-lilac-soft flex items-center justify-center overflow-hidden shrink-0">
                  <FortuneIcon type={cfg.type} year={cfg.year} size={40} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-11 font-bold text-text-light">사주</p>
                  <p className="text-14 font-bold text-eye-purple leading-tight">{cfg.label}</p>
                  <p className="text-12 text-text-light mt-0.5 truncate">{cfg.tagline}</p>
                </div>
                <span className="text-12 font-bold text-accent shrink-0">
                  <Stars cost={cfg.cost} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ━━━ 매일 무료로 — 별마루만(운영자 12-06) ━━━ */}
      <Title kind="today">매일 무료로</Title>
      <div className="mb-6">{byeolmaru}</div>

      {/* ━━━ 사주로도 볼 수 있어 ━━━ */}
      <Title
        kind="fortune"
        right={
          <Link
            href="/fortune"
            onClick={() => trackUiEvent("home_saju_all_clicked")}
            className="inline-flex items-center text-12 font-bold text-accent"
          >
            전체 보기 <Icon name="chev_r" size={14} />
          </Link>
        }
      >
        사주로도 볼 수 있어
      </Title>
      <div className="grid grid-cols-3 gap-2 mb-6">
        {picks.map((cfg) => (
          <Link
            key={cfg.emotionTag}
            href={cfg.href}
            onClick={sajuClick(cfg, "picks")}
            className="bg-white rounded-2xl shadow-card px-2 py-3 flex flex-col items-center text-center gap-1.5"
          >
            <div className="w-12 h-12 rounded-xl bg-lilac-soft flex items-center justify-center overflow-hidden">
              <FortuneIcon type={cfg.type} year={cfg.year} size={40} />
            </div>
            <p className="text-12 font-bold text-eye-purple leading-tight break-keep">{homeSajuName(cfg)}</p>
            <p className="text-11 font-bold text-accent">
              <Stars cost={cfg.cost} />
            </p>
          </Link>
        ))}
      </div>

      {/* ━━━ 이런 고민도 있어 ━━━ */}
      <Title kind="other" tag="타로 상담">이런 고민도 있어</Title>
      <div className="grid grid-cols-3 gap-2.5 mb-3">
        {HOME_MORE_TAGS.map(byTag).map((option) => (
          <button
            key={option.tag}
            onClick={() => onSelect(option.tag, "more")}
            className="bg-white rounded-2xl shadow-card px-2 py-3.5 flex flex-col items-center gap-2 text-center"
          >
            <Image src={option.icon} alt="" width={40} height={40} className="object-contain" />
            <p className="text-12 font-bold text-eye-purple leading-tight break-keep">{shortLabel(option.tag)}</p>
          </button>
        ))}
      </div>
    </>
  );
}
