"use client";

// components/mypage/InviteFriends.tsx — 마이페이지 '친구 초대' 칸.
// 초대 링크를 받아 카카오톡·링크로 보낸다. 불러오기 실패(비로그인 포함)면 칸 전체를 숨긴다.
import { useEffect, useState } from "react";
import { shareToKakao, isKakaoReady } from "@/lib/kakao-share";
import { isShareCancel } from "@/lib/share-cancel";

interface ReferralMe {
  code: string;
  invitedCount: number;
  starsEarned: number;
  inviteeStars: number;
  inviterStars: number;
}

const SHARE_TITLE = "친구가 별콩톡에 초대했어요";

export default function InviteFriends() {
  const [info, setInfo] = useState<ReferralMe | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/referral/me", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<ReferralMe>) : null))
      .then((d) => {
        if (alive && d && typeof d.code === "string") setInfo(d);
      })
      .catch(() => {
        /* 실패하면 칸을 숨긴다 */
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!info) return null;

  const say = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(null), 2200);
  };
  const link = `${location.origin}/invite/${info.code}`;
  const description = `지금 가입하면 별 ${info.inviteeStars}개를 받아요`;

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

  const rule =
    info.inviteeStars === info.inviterStars
      ? `링크를 받은 친구가 바로 가입하면 둘 다 별 ${info.inviteeStars}개씩`
      : `링크를 받은 친구가 바로 가입하면 친구 ${info.inviteeStars}개 · 나 ${info.inviterStars}개`;

  return (
    <div className="w-full max-w-md mx-auto px-5 mb-7">
      <div className="text-15 font-bold text-eye-purple mb-3">친구 초대</div>
      <div className="card relative">
        <p className="text-13 text-eye-purple font-medium">{rule}</p>
        <button
          type="button"
          onClick={() => void copyLink()}
          className="mt-1 block w-full truncate text-left text-12 text-text-light underline"
        >
          {link}
        </button>
        <p className="mt-1 text-12 text-text-light">
          초대로 가입한 친구 {info.invitedCount}명 · 받은 별 {info.starsEarned}개
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={shareKakao} className="btn btn-primary btn-sm">
            카카오톡으로 보내기
          </button>
          <button type="button" onClick={() => void shareLink()} className="btn btn-secondary btn-sm">
            링크 보내기
          </button>
        </div>
        {toast && (
          <div className="absolute -top-10 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-night px-3 py-2 text-12 text-white shadow-float">
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}
