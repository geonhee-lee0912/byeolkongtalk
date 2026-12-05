"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { EmotionTag } from "@/lib/emotions";
import { beginConsultation } from "@/lib/consultation-entry";
import { trackUiEvent } from "@/lib/analytics/ui-events";

/** 목차를 지나 본문을 읽는 동안만 뜨는 얇은 버튼. 물어보기 칩이 보이면(또는 지나면) 다시 숨는다 — 칩·입력칸을 가리지 않고, 같은 버튼이 두 번 보이지 않게 */
export default function StickyAsk({
  tag,
  page,
  slug,
  afterId,
  untilId,
}: {
  tag: EmotionTag;
  page: "question" | "card";
  slug: string;
  /** 이 표식이 화면 위로 지나가면 나타난다 */
  afterId: string;
  /** 이 칸이 화면에 들어오면 숨는다 */
  untilId: string;
}) {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const after = document.getElementById(afterId);
    const until = document.getElementById(untilId);
    if (!after || !until) return;
    // IntersectionObserver 는 쓰지 않는다 — 교차가 바뀔 때만 알려 줘서, 화면을 건너뛰는 이동(맨 끝 → 중간)이면
    // 상태가 옛값에 머문다(실측 12-05). 스크롤마다 위치를 직접 잰다(rAF 로 한 프레임 한 번).
    let raf = 0;
    const measure = () => {
      raf = 0;
      const passed = after.getBoundingClientRect().top < 0;
      const reached = until.getBoundingClientRect().top < window.innerHeight;
      setShow(passed && !reached);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [afterId, untilId]);

  if (!mounted) return null;
  // body 로 빼낸다 — 가이드 레이아웃의 animate-fade-in 이 transform 을 남겨 fixed 가 화면이 아니라 글 상자에 붙는다(실측 12-05)
  return createPortal(
    // 하단 탭(4rem) 위에 띄운다 — app/shop 결제 버튼과 같은 자리
    <div
      className={`fixed inset-x-0 z-30 pointer-events-none transition duration-200 ${show ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"}`}
      style={{ bottom: "calc(4rem + env(safe-area-inset-bottom))" }}
      aria-hidden={!show}
    >
      <div className="max-w-md mx-auto px-5 pb-2.5">
        <button
          type="button"
          tabIndex={show ? 0 : -1}
          onClick={() => {
            trackUiEvent("guide_ask_clicked", { meta: { surface: "sticky", page, slug } });
            router.push(beginConsultation(tag));
          }}
          className={`w-full h-11 rounded-full bg-accent text-white text-14 font-bold shadow-card ${show ? "pointer-events-auto" : ""}`}
        >
          내 이야기로 별콩이에게 물어보기
        </button>
      </div>
    </div>,
    document.body,
  );
}
