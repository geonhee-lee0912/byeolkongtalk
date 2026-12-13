"use client";

import type { SajuResult } from "@/lib/saju/calc";
import { ELEMENT_COLORS, type FiveElement } from "@/lib/saju/elements";
import Icon from "@/components/common/Icon";
import type { PillarKey } from "@/lib/saju/talk/material";

// 시주-left 정렬 (항상). 강조는 key === "day"로 판정하므로 순서만 반전.
const PILLAR_LABELS: { key: "year" | "month" | "day" | "hour"; label: string }[] = [
  { key: "hour", label: "시주" },
  { key: "day", label: "일주" },
  { key: "month", label: "월주" },
  { key: "year", label: "연주" },
];

const ELEMENTS: FiveElement[] = ["목", "화", "토", "금", "수"];

export interface SajuBoardProps {
  saju: SajuResult;
  // false면 오행 카운트만 노출하고 일간·음양 요약은 숨김 (마이페이지 프로필 카드용)
  showDetail?: boolean;
  /** 오행 개수 줄 위 작은 이름표 — 같은 화면에 다른 오행 숫자가 함께 있을 때(사주 MBTI '기운 세기')만 */
  countLabel?: string;
  /** 사주톡 — 별콩이가 지금 얘기하는 기둥을 밝힌다(나머지는 살짝 흐리게). partner_day 는 일주와 같은 칸(호출부가 상대 사주를 넘긴다) */
  highlight?: PillarKey | null;
  /** 사주톡 대화 속 작은 판 — 네 기둥만(오행 요약·일간 줄 없음) */
  compact?: boolean;
  /** 사주톡 입구 — 네 기둥이 연주부터 하나씩 놓인다 */
  reveal?: boolean;
  /** 태어난 시간을 모르면 시주 자리에 흐린 '모름' 칸을 둔다(사주톡 — 자정으로 계산한 가짜 시주를 보이지 않게.
   *  예전엔 칸을 빼 셋만 보였는데, 왜 셋인지 헷갈려 자리를 남겼다 — 운영자 12-13) */
  blankUnknownHour?: boolean;
  /** 밤하늘 판 위(사주톡 대화·결과) — 기둥 이름 글자를 밝게 */
  onNight?: boolean;
}

const REVEAL_ORDER: Record<"year" | "month" | "day" | "hour", number> = { year: 0, month: 1, day: 2, hour: 3 };

function getStemElement(stem: string): FiveElement {
  // 천간 → 오행 매핑 (manseryeok 와 동일)
  if (stem === "갑" || stem === "을") return "목";
  if (stem === "병" || stem === "정") return "화";
  if (stem === "무" || stem === "기") return "토";
  if (stem === "경" || stem === "신") return "금";
  return "수"; // 임/계
}

function getBranchElement(branch: string): FiveElement {
  if (branch === "인" || branch === "묘") return "목";
  if (branch === "사" || branch === "오") return "화";
  if (branch === "진" || branch === "축" || branch === "술" || branch === "미") return "토";
  if (branch === "신" || branch === "유") return "금";
  return "수"; // 자/해
}

export default function SajuBoard({
  saju,
  showDetail = true,
  countLabel,
  highlight = null,
  compact = false,
  reveal = false,
  blankUnknownHour = false,
  onNight = false,
}: SajuBoardProps) {
  // 어드민에서 비-사주 reading(saju_data 가 SajuResult 형태가 아닌 경우 — 예: sim 의
  // today_letters 데이터)을 넘기면 elementCount 가 없어 Object.values 가 터진다.
  // 방어: SajuResult 형태(elementCount)가 아니면 렌더 생략. (모든 호출처 공통 안전망)
  if (!saju?.elementCount) return null;
  const maxCount = Math.max(...Object.values(saju.elementCount));
  const hl = highlight === "partner_day" ? "day" : highlight;
  const hl4 = hl === "year" || hl === "month" || hl === "day" || hl === "hour" ? hl : null;
  const blankHour = blankUnknownHour && !saju.input.hourKnown;

  return (
    <div className={`w-full max-w-md mx-auto ${compact ? "px-0" : "px-5"}`}>
      {/* 4기둥 그리드 */}
      <div className={`grid grid-cols-4 max-w-[360px] gap-2.5 ${compact ? "mb-0" : "mb-6"} mx-auto`}>
        {PILLAR_LABELS.map(({ key, label }) => {
          if (key === "hour" && blankHour) {
            // 시간 모름 — 글자 대신 '?'·'모름'. 위아래 두 칸 모양은 다른 기둥과 같게
            const cell = `${compact ? "py-2" : "py-3"} px-2 flex flex-col items-center border border-dashed ${
              onNight ? "border-white/25 bg-night text-white/45" : "border-lilac-mid bg-lilac-soft/30 text-text-light"
            }`;
            return (
              <div key={key} className={`flex flex-col${hl4 ? " opacity-40" : ""}`}>
                <div className={`text-11 text-center mb-1.5 ${onNight ? "text-white/70" : "text-text-light"}`}>{label}</div>
                <div className={`rounded-t-xl ${cell}`}>
                  <div className={`${compact ? "text-22" : "text-28"} font-bold leading-none font-sans`}>?</div>
                  <div className="text-11 mt-1 font-bold">모름</div>
                </div>
                <div className={`rounded-b-xl border-t-0 ${cell}`}>
                  <div className={`${compact ? "text-22" : "text-28"} font-bold leading-none font-sans`}>?</div>
                  <div className="text-11 mt-1 font-bold">모름</div>
                </div>
              </div>
            );
          }
          const pillar = saju.pillars[key];
          const stemEl = getStemElement(pillar.stem);
          const branchEl = getBranchElement(pillar.branch);
          const isDayMaster = key === "day";
          const stemHanja = pillar.hanja[0];
          const branchHanja = pillar.hanja[1];

          return (
            <div
              key={key}
              className={`flex flex-col transition-opacity${reveal ? " animate-pillar-reveal" : ""}${
                // 짚은 기둥 — 이름을 보라 알약으로, 나머지는 흐리게(운영자 12-13 A안. 금테 링은 뺐다)
                hl4 && hl4 !== key ? " opacity-40" : ""
              }`}
              style={reveal ? { animationDelay: `${REVEAL_ORDER[key] * 450}ms` } : undefined}
            >
              <div
                className={`text-11 text-center mb-1.5 ${
                  hl4 === key ? "rounded-full bg-accent text-white font-bold" : onNight ? "text-white/70" : "text-text-light"
                }`}
              >
                {label}
                {isDayMaster && (
                  <span className="ml-1 text-gold font-bold"><Icon name="rate_on" size={16} /></span>
                )}
              </div>

              {/* 천간 */}
              <div
                // 금(金)은 바탕이 흰색이라 흰 카드 위에서 칸이 사라진다 — 얇은 안쪽 테두리로 칸을 보이게(색은 그대로)
                className={`rounded-t-xl px-2 ${compact ? "py-2" : "py-3"} flex flex-col items-center${stemEl === "금" ? " ring-1 ring-inset ring-lilac-mid/40" : ""}`}
                style={{
                  backgroundColor: ELEMENT_COLORS[stemEl].bg,
                  color: ELEMENT_COLORS[stemEl].text,
                }}
              >
                <div className={`${compact ? "text-22" : "text-28"} font-bold leading-none font-sans`}>
                  {stemHanja}
                </div>
                <div className="text-11 mt-1 font-bold opacity-80">{pillar.stem}</div>
              </div>

              {/* 지지 */}
              <div
                className={`rounded-b-xl px-2 ${compact ? "py-2" : "py-3"} flex flex-col items-center border-t border-white/30${branchEl === "금" ? " ring-1 ring-inset ring-lilac-mid/40" : ""}`}
                style={{
                  backgroundColor: ELEMENT_COLORS[branchEl].bg,
                  color: ELEMENT_COLORS[branchEl].text,
                }}
              >
                <div className={`${compact ? "text-22" : "text-28"} font-bold leading-none font-sans`}>
                  {branchHanja}
                </div>
                <div className="text-11 mt-1 font-bold opacity-80">{pillar.branch}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 시주 모름 안내 */}
      {!compact && !blankHour && !saju.input.hourKnown && (
        <p className="text-11 text-text-light text-center mb-4 -mt-3">
          시간을 몰라 시주는 참고용으로 봐줘
        </p>
      )}

      {compact ? null : (
      <>
      {/* 오행 요약 — 폭을 위 8자 판(300px)에 맞추고, 일간·음양은 아래 한 줄로 */}
      <div className="card-inner max-w-[360px] mx-auto">
        {countLabel && <p className="text-11 text-text-light text-center mb-1.5">{countLabel}</p>}
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
          {ELEMENTS.map((el) => {
            const count = saju.elementCount[el];
            const isMax = count === maxCount && maxCount > 0;
            return (
              <span
                key={el}
                className="inline-flex items-center gap-1 text-12"
              >
                <span
                  className={`inline-flex w-5 h-5 rounded-lg items-center justify-center text-11 font-bold ${
                    isMax ? "ring-1 ring-eye-purple/40" : ""
                  }`}
                  style={{
                    backgroundColor: ELEMENT_COLORS[el].bg,
                    color: ELEMENT_COLORS[el].text,
                  }}
                >
                  {el}
                </span>
                <span className={isMax ? "font-bold text-eye-purple" : "text-text-light"}>
                  {count}
                </span>
              </span>
            );
          })}
        </div>
        {showDetail && (
          <div className="flex items-center justify-center gap-x-2 mt-2 text-12 text-text-light">
            <span>
              일간 <span className="text-eye-purple font-bold">{saju.dayStem}</span>
              ({saju.dayElement})
            </span>
            <span className="text-lilac-mid/60">·</span>
            <span>
              양 {saju.yinYangCount.yang} · 음 {saju.yinYangCount.yin}
            </span>
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
}
