"use client";

import Image from "next/image";
import type { ReactNode } from "react";

// 고민 적기 — 별콩이 밤하늘 대화창(별콩이 말풍선 + 아래 붙은 입력칸). 타로 /concern 에서 뺐다 — 사주 고민 적기도 같은 화면(사주톡 타로 흐름 12-13).
// examples — 별콩이 말 아래 붙는 예시 목록 카드(연도 고민). 있으면 입력칸 위 여백이 줄어든다
export default function ConcernChatPanel({
  value,
  onChange,
  maxLen,
  examples,
}: {
  value: string;
  onChange: (v: string) => void;
  maxLen: number;
  examples?: ReactNode;
}) {
  return (
    <div className="w-full max-w-md mx-auto px-5 mb-6">
      <div
        className="relative rounded-2xl border border-lilac-deep/30 overflow-hidden"
        style={{
          background:
            "linear-gradient(180deg, #16122E 0%, #241C49 45%, #382C6B 100%)", // design-allow: 고민 화면 밤하늘 채팅창(스펙 §2.8 장면)
          boxShadow:
            "0 4px 20px rgba(30,22,53,0.15), inset 0 1px 0 rgba(255,255,255,0.05)",
        }}
      >
        {/* 위 바 — 카톡 대화방 이름처럼 얇게(작은 얼굴 + 이름). 디자인 다듬기 ② /concern 운영자 K1안 11-12 */}
        <div
          className="relative z-10 flex items-center gap-2 px-4 py-2.5"
          style={{ background: "#4A3877" }}
        >
          <span className="relative w-7 h-7 flex-shrink-0">
            <Image
              src="/profile.png"
              alt=""
              fill
              sizes="28px"
              className="rounded-full object-cover"
            />
          </span>
          <p className="text-15 font-bold text-white">별콩이</p>
        </div>

        {/* 별 파티클 */}
        <div className="absolute inset-0 pointer-events-none" aria-hidden>
          <div className="absolute top-[26%] left-[12%] w-1 h-1 bg-gold/60 rounded-full" />
          <div
            className="absolute top-[34%] right-[16%] w-1.5 h-1.5 bg-gold-soft/50 rounded-full"
            style={{ animationDelay: "0.5s" }}
          />
          <div
            className="absolute top-[50%] left-[20%] w-1 h-1 bg-white/40 rounded-full"
            style={{ animationDelay: "0.3s" }}
          />
          <div
            className="absolute top-[44%] right-[10%] w-1 h-1 bg-gold/40 rounded-full"
            style={{ animationDelay: "0.9s" }}
          />
          <div
            className="absolute top-[64%] right-[26%] w-1 h-1 bg-lilac/50 rounded-full"
            style={{ animationDelay: "0.2s" }}
          />
          <div
            className="absolute top-[70%] left-[16%] w-1 h-1 bg-gold-soft/40 rounded-full"
            style={{ animationDelay: "1.2s" }}
          />
        </div>

        <div className="relative pt-9 flex flex-col">
          {/* 별콩이 말 — 카톡처럼 왼쪽 프사 + 이름 + 흰 말풍선(실제 대화 화면의 별콩이 말과 같은 쪽) */}
          <div className="flex items-start gap-2 self-start max-w-[86%] px-3.5">
            <span className="relative w-10 h-10 flex-shrink-0 rounded-2xl overflow-hidden bg-white">
              <Image src="/profile.png" alt="별콩이" fill sizes="40px" className="object-cover" />
            </span>
            <div className="min-w-0">
              <p className="text-12 text-accent-on-dark mb-1 ml-0.5">별콩이</p>
              <div className="bg-white rounded-2xl rounded-tl-sm px-3.5 py-2.5">
                <p className="text-14 font-bold text-eye-purple leading-tight">
                  무슨 일이 있었어?
                </p>
                <p className="text-12 text-text-light mt-1 leading-relaxed">
                  천천히, 생각나는 대로 적어줘
                </p>
              </div>
            </div>
          </div>

          {/* 예시 목록(지금은 타로 연도 고민만) — 별콩이가 내미는 예시 목록(운영자 12-06 A안). 누르면 입력칸이 채워지고, 고쳐 써도 된다.
              오른쪽 흰 말풍선은 '내가 보낸 말'처럼 보여 선택지로 안 읽혀서 별콩이 쪽에 목록 카드로 붙였다 */}
          {examples && (
            <div className="mt-2 pl-[62px] pr-3.5">
              {examples}
            </div>
          )}

          {/* 사용자 입력 */}
          {/* 입력칸 — 카톡 메시지 입력창처럼 판 아래에 끝까지 붙는다. 밤 판을 넉넉히(mt-21) 두고 입력칸은 160px(운영자 X안 11-13) */}
          <div className={`flex w-full ${examples ? "mt-5" : "mt-21"}`}>
            <div className="relative flex-1 bg-white focus-within:ring-2 focus-within:ring-inset focus-within:ring-lilac-deep/50 transition-all">
              <textarea
                value={value}
                onChange={(e) => onChange(e.target.value.slice(0, maxLen))}
                placeholder="요즘 마음에 남는 일을 솔직하게 적어줘.&#10;상황, 사람, 내 마음... 뭐든 좋아"
                className="w-full h-40 px-4 pt-3.5 pb-1.5 bg-transparent text-14 text-eye-purple leading-relaxed resize-none focus:outline-none placeholder:text-text-faint"
              />
              <div className="flex justify-between items-center px-4 pb-2.5 text-11">
                <span className="text-text-light">
                  구체적일수록 더 깊은 대화가 가능해
                </span>
                <span
                  className={`font-semibold tabular-nums ${
                    value.length > maxLen
                      ? "text-red-500"
                      : value.length >= maxLen * 0.85
                      ? "text-gold"
                      : "text-text-light"
                  }`}
                >
                  {value.length} / {maxLen}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
