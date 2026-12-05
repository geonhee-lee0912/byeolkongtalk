"use client";

import { useRouter } from "next/navigation";
import type { EmotionTag } from "@/lib/emotions";
import { beginConsultationWith } from "@/lib/consultation-entry";
import { trackUiEvent } from "@/lib/analytics/ui-events";

/** 누르면 그 문장으로 바로 상담 — /concern 칸에 문장이 채워진 채 열린다(로그인 전이면 로그인 먼저) */
export default function AskChips({
  tag,
  asks,
  page,
  slug,
  title = "이런 것도 물어볼 수 있어",
  surface = "chip",
  id,
}: {
  tag: EmotionTag;
  asks: string[];
  page: "question" | "card";
  slug: string;
  title?: string | null;
  surface?: "chip" | "position";
  id?: string;
}) {
  const router = useRouter();
  return (
    <div id={id} className="mt-6">
      {title && <h2 className="text-15 font-bold text-eye-purple mb-2.5">{title}</h2>}
      <div className="flex flex-col items-start gap-2">
        {asks.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => {
              trackUiEvent("guide_ask_clicked", { meta: { surface, page, slug } });
              router.push(beginConsultationWith(tag, q));
            }}
            className="max-w-[85%] text-left bg-accent text-white text-14 leading-snug px-3.5 py-2.5 rounded-2xl rounded-bl-sm active:scale-[0.99] transition break-keep"
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}
