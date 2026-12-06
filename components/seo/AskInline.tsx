"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { EmotionTag } from "@/lib/emotions";
import { beginConsultationWith } from "@/lib/consultation-entry";
import { trackUiEvent } from "@/lib/analytics/ui-events";

// 고민 적기 화면(app/concern/page.tsx)의 입력칸과 같은 제한 — 넘치면 그 화면에서 잘린다
const MAX_LEN = 200;

/** 글 끝 "이어서 묻기" — 적은 문장을 들고 고민 적기 화면으로 간다(그 화면을 건너뛰지 않는다: 위기 감지·글자 수 제한이 거기 있다) */
export default function AskInline({
  tag,
  page,
  slug,
  id = "ask",
}: {
  tag: EmotionTag;
  page: "question" | "card";
  slug: string;
  id?: string;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  return (
    <section id={id} className="card mt-8">
      <p className="text-14 font-bold text-eye-purple leading-snug">이어서 묻기</p>
      <p className="text-12 text-text-light mt-1">별콩이가 카드를 펼쳐서 너의 이야기로 읽어 줄게</p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, MAX_LEN))}
        maxLength={MAX_LEN}
        rows={3}
        placeholder="상황을 한두 줄 적어 줘"
        className="mt-3 w-full px-3.5 py-3 rounded-xl bg-cream text-14 text-eye-purple leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-lilac placeholder:text-text-faint"
      />
      {/* 고민 적기 화면과 같은 글자 수 줄 — 거의 다 차면 강조색 */}
      <div className="mt-1 flex items-center justify-between px-1 text-11">
        <span className="text-text-light">구체적일수록 더 깊은 대화가 가능해</span>
        <span className={`font-semibold tabular-nums ${text.length >= MAX_LEN * 0.85 ? "text-accent" : "text-text-light"}`}>
          {text.length} / {MAX_LEN}
        </span>
      </div>
      <button
        type="button"
        onClick={() => {
          trackUiEvent("guide_ask_clicked", { meta: { surface: "inline", page, slug } });
          router.push(beginConsultationWith(tag, text));
        }}
        className="mt-3 btn btn-primary btn-lg w-full"
      >
        별콩이에게 물어보기
      </button>
    </section>
  );
}
