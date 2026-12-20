"use client";

// 카카오톡으로 보내기 · 링크 복사 버튼. 마이 탭 '친구 초대' 칸과 초대 페이지(내 링크 화면)가 같이 쓴다.
// 주소 줄·폰 공유창 버튼은 '링크 복사' 하나로 바꿨다(운영자 12-19 — 앱 웹뷰에서 공유창이 안 뜨는 폰도 같이 막힌다).
import { useState } from "react";
import { shareToKakao, isKakaoReady } from "@/lib/kakao-share";
import { isShareCancel } from "@/lib/share-cancel";
import { trackUiEvent } from "@/lib/analytics/ui-events";
import { INVITE_OG_PATH } from "@/lib/referral/invite-og";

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

  // 카카오를 못 쓸 때의 대체 — 모바일은 기기 공유창, 아니면(또는 취소 외 실패) 링크 복사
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
        imageUrl: `${location.origin}${INVITE_OG_PATH}`,
        link,
        buttonTitle: "별 받으러 가기",
      });
    if (!ok) void shareLink();
  };

  return (
    <div className="relative w-full">
      <div className="grid grid-cols-2 gap-2">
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
            trackUiEvent("invite_share_clicked", { meta: { method: "copy", surface } });
            void copyLink();
          }}
          className="btn btn-secondary btn-sm"
        >
          링크 복사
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
