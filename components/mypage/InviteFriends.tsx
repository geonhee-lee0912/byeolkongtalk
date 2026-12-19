"use client";

// components/mypage/InviteFriends.tsx — 마이페이지 '친구 초대' 칸.
// 초대 링크를 받아 카카오톡·링크로 보낸다. 불러오기 실패(비로그인 포함)면 칸 전체를 숨긴다.
import { useEffect, useState } from "react";
import InviteShareButtons from "@/components/referral/InviteShareButtons";

interface ReferralMe {
  code: string;
  invitedCount: number;
  starsEarned: number;
  inviteeStars: number;
  inviterStars: number;
  welcomeStars: number;
}

export default function InviteFriends() {
  const [info, setInfo] = useState<ReferralMe | null>(null);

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

  const inviteeTotal = info.welcomeStars + info.inviteeStars;

  return (
    <div className="w-full max-w-md mx-auto px-5 mb-7">
      <div className="text-15 font-bold text-eye-purple mb-3">친구 초대</div>
      <div className="card">
        <p className="text-17 font-bold text-eye-purple">친구 한 명 오면 별 {info.inviterStars}개</p>
        <p className="mt-1 text-13 text-text-light">링크로 들어와 가입한 친구도 별 {inviteeTotal}개를 받아요</p>
        <p className="mt-2 text-12 text-text-light">
          초대로 가입한 친구 {info.invitedCount}명 · 받은 별 {info.starsEarned}개
        </p>
        <div className="mt-2">
          <InviteShareButtons code={info.code} inviteeTotalStars={inviteeTotal} surface="mypage" />
        </div>
      </div>
    </div>
  );
}
