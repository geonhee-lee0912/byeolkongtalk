import Image from "next/image";
import type { ReactNode } from "react";
import {
  EMOTION_OPTIONS,
  EMOTION_GRADIENTS,
  EMOTION_SHORT_LABELS,
  LOVE_TAGS,
  OTHER_TAGS,
  type EmotionTag,
} from "@/lib/emotions";
import SectionMark from "@/components/common/SectionMark";

/** 고민 고르기 버튼 — 가이드 타로톡 소개가 쓴다(첫 화면은 12-06 홈 1단계부터 HomeFeed). 누를 때 갈 곳은 부르는 쪽이 정한다.
 *  middle: 연애 고민과 다른 고민 사이에 끼울 것(첫 화면은 별마루 카드) */
export default function TopicGrid({ onSelect, middle }: { onSelect: (tag: EmotionTag) => void; middle?: ReactNode }) {
  const highlightOptions = EMOTION_OPTIONS.filter((o) => LOVE_TAGS.includes(o.tag));
  const normalOptions = EMOTION_OPTIONS.filter((o) => OTHER_TAGS.includes(o.tag));

  return (
    <>
      <p className="text-15 text-eye-purple font-bold mb-3 px-1 flex items-center gap-1.5">
        <SectionMark kind="love" /> 연애 고민
      </p>

      {/* 연애 고민 — A: 인기 2개(제목+설명+해시태그) / B: 나머지 4개(2열 세로형) */}
      <div className="flex flex-col gap-2.5 mb-3">
        {highlightOptions.slice(0, 2).map((option) => {
          const gradient = EMOTION_GRADIENTS[option.tag];
          return (
            <button
              key={option.tag}
              onClick={() => onSelect(option.tag)}
              className="card flex items-center gap-3.5 transition-all text-left group"
            >
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 overflow-hidden"
                style={{ background: gradient }}
              >
                <Image
                  src={option.icon}
                  alt=""
                  width={42}
                  height={42}
                  className="object-contain group-hover:scale-110 transition-transform"
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-eye-purple text-17">
                  {option.tag}
                </p>
                <p className="text-12 text-text-light mt-0.5 leading-snug">
                  {option.description}
                </p>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {option.hashtags.slice(0, 3).map((h) => (
                    <span
                      key={h}
                      className="text-11 font-bold text-accent bg-lilac-soft/60 px-2 py-0.5 rounded-full"
                    >
                      #{h}
                    </span>
                  ))}
                </div>
              </div>
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-2.5 mb-4">
        {highlightOptions.slice(2).map((option) => {
          const gradient = EMOTION_GRADIENTS[option.tag];
          const label = EMOTION_SHORT_LABELS[option.tag] ?? option.tag;
          return (
            <button
              key={option.tag}
              onClick={() => onSelect(option.tag)}
              className="bg-white rounded-2xl shadow-card p-3 flex items-center gap-2.5 transition-all text-left group"
            >
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden"
                style={{ background: gradient }}
              >
                <Image
                  src={option.icon}
                  alt=""
                  width={32}
                  height={32}
                  className="object-contain group-hover:scale-110 transition-transform"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-eye-purple text-14 leading-tight truncate">
                  {label}
                </p>
                <p className="mt-[3px] text-11 font-bold text-accent truncate">
                  #{option.hashtags[0]}
                  {option.hashtags[1] ? ` · ${option.hashtags[1]}` : ""}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {middle}

      {/* 다른 고민 */}
      <p className="text-15 text-eye-purple font-bold mb-3 px-1 flex items-center gap-1.5">
        <SectionMark kind="other" /> 다른 고민
      </p>

      <div className="grid grid-cols-2 gap-2.5 mb-3">
        {normalOptions.map((option) => {
          const gradient = EMOTION_GRADIENTS[option.tag];
          const label = EMOTION_SHORT_LABELS[option.tag] ?? option.tag;
          return (
            <button
              key={option.tag}
              onClick={() => onSelect(option.tag)}
              className="bg-white rounded-2xl shadow-card p-3 flex items-center gap-2.5 transition-all text-left group"
            >
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden"
                style={{ background: gradient }}
              >
                <Image
                  src={option.icon}
                  alt=""
                  width={32}
                  height={32}
                  className="object-contain group-hover:scale-110 transition-transform"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-eye-purple text-14 leading-tight truncate">
                  {label}
                </p>
                <p className="mt-[3px] text-11 font-bold text-accent truncate">
                  #{option.hashtags[0]}
                  {option.hashtags[1] ? ` · ${option.hashtags[1]}` : ""}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
}
