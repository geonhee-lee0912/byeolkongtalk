"use client";

// 초대 링크 줄(눌러서 복사) + 카카오톡·링크 보내기 버튼. 마이 탭 '친구 초대' 칸과 초대 페이지(내 링크 화면)가 같이 쓴다.
import { useState } from "react";
import { shareToKakao, isKakaoReady } from "@/lib/kakao-share";
import { isShareCancel } from "@/lib/share-cancel";
import { trackUiEvent } from "@/lib/analytics/ui-events";

const SHARE_TITLE = "친구가 별콩톡에 초대했어요";

export default function InviteShareButtons({
  code,
  inviteeTotalStars,
  surface,
}: {
  code: string;
  inviteeTotalStars: number;
  surface: "mypage" | "invite_self";
}) {
  const [toast, setToast] = useState<string | null>(null);

  const say = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(null), 2200);
  };
  const link = `${location.origin}/invite/${code}`;
  const description = `지금 가입하면 별 ${inviteeTotalStars}개를 받아요`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      say("링크를 복사했어요");
    } catch {
      say("복사를 못 했어요");
    }
  };

  // 모바일은 기기 공유창, 아니면(또는 취소 외 실패) 링크 복사
  const shareLink = async () => {
    const isMobile =
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints ?? 0) > 1;
    if (isMobile && navigator.share) {
      try {
        await navigator.share({ title: SHARE_TITLE, text: description, url: link });
        return;
      } catch (e) {
        if (isShareCancel(e)) return;
        /* 그 밖의 실패 — 링크 복사로 */
      }
    }
    await copyLink();
  };

  const shareKakao = () => {
    const ok =
      isKakaoReady() &&
      shareToKakao({
        title: SHARE_TITLE,
        description,
        imageUrl: `${location.origin}/opengraph-image`,
        link,
        buttonTitle: "별 받으러 가기",
      });
    if (!ok) void shareLink();
  };

  return (
    <div className="relative w-full">
      <button
        type="button"
        onClick={() => {
          trackUiEvent("invite_share_clicked", { meta: { method: "copy", surface } });
          void copyLink();
        }}
        className="mt-1 block w-full truncate text-left text-12 text-text-light underline"
      >
        {link}
      </button>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            trackUiEvent("invite_share_clicked", { meta: { method: "kakao", surface } });
            shareKakao();
          }}
          className="btn btn-primary btn-sm"
        >
          카카오톡으로 보내기
        </button>
        <button
          type="button"
          onClick={() => {
            trackUiEvent("invite_share_clicked", { meta: { method: "device", surface } });
            void shareLink();
          }}
          className="btn btn-secondary btn-sm"
        >
          링크 보내기
        </button>
      </div>
      {toast && (
        <div className="absolute -top-10 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-night px-3 py-2 text-12 text-white shadow-float">
          {toast}
        </div>
      )}
    </div>
  );
}
