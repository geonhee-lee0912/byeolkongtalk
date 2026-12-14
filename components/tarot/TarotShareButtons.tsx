"use client";

import type { ReactNode } from "react";
import { useOverlayClose } from "@/components/common/overlay-close";

// 공유 시트의 칸·아이콘 — 운세 결과·별마루 공유 시트·별자리 초대가 같이 쓴다.
// 타로 상담 결과의 '공유하기'는 상담 결과 공유를 닫으며(운영자 12-11) 뺐다 — 공유 글·공개 화면에 손님 고민과 대화 전체가 실렸다.
// 아이콘 셋은 면 아이콘 30종(components/common/Icon)에 없는 것이라 여기 선 그림으로 둔다 — 카톡 말풍선은 원래 있던 그림.
const line = (d: ReactNode, size: number) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);
export const SHARE_ICON = line(<><path d="M12 3v12" /><path d="m7 8 5-5 5 5" /><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></>, 18);
export const LINK_ICON = line(<><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" /><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" /></>, 24);
export const SAVE_ICON = line(<><path d="M12 4v11" /><path d="m7 10 5 5 5-5" /><path d="M5 20h14" /></>, 24);
export const KAKAO_ICON = (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M12 3C6.5 3 2 6.6 2 11c0 2.8 1.8 5.3 4.6 6.8L5.4 22l4.6-2.5c.7.1 1.4.1 2 .1 5.5 0 10-3.6 10-8S17.5 3 12 3z" />
  </svg>
);

/** 시트 안 공유 칸 하나 — 누르면 시트를 닫고 그 공유를 한다(운세 결과 공유 시트도 같이 쓴다) */
export function ShareOption({
  icon,
  label,
  circleClass,
  disabled,
  onPick,
}: {
  icon: ReactNode;
  label: string;
  circleClass: string;
  disabled?: boolean;
  onPick: () => void;
}) {
  const close = useOverlayClose();
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        onPick(); // 기기 공유창(navigator.share)은 누른 그 순간에 불러야 열린다 — 닫기보다 먼저
        close();
      }}
      className="flex flex-col items-center gap-2 disabled:opacity-50"
    >
      <span className={`w-14 h-14 rounded-full flex items-center justify-center ${circleClass}`}>{icon}</span>
      <span className="text-13 font-semibold text-eye-purple">{label}</span>
    </button>
  );
}
