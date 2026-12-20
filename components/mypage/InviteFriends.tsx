"use client";

// components/mypage/InviteFriends.tsx — 마이페이지 '친구 초대' 칸(내 사주 아래·계정 위).
// 초대 성과를 금색 띠 한 문장으로 먼저 보이고(운영자 12-19 시안 B), 초대 링크를 카카오톡·복사로 보낸다.
// 불러오기 실패(비로그인 포함)면 칸 전체를 숨긴다.
import { useEffect, useState } from "react";
import Icon from "@/components/common/Icon";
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

  // 홈 배너 '초대하기'(/mypage#invite)로 왔으면 칸이 그려진 뒤 그 자리로 — 칸은 불러온 뒤에야 생겨 브라우저가 못 찾는다
  useEffect(() => {
    if (info && window.location.hash === "#invite") document.getElementById("invite")?.scrollIntoView({ block: "start" });
  }, [info]);

  if (!info) return null;

  const inviteeTotal = info.welcomeStars + info.inviteeStars;

  return (
    <div id="invite" className="w-full max-w-md mx-auto px-5 mb-7 scroll-mt-20">
      <div className="text-15 font-bold text-eye-purple mb-3">친구 초대</div>
      <div className="card">
        <div className="rounded-xl bg-gold-wash px-4 py-3.5 flex items-center gap-3">
          <span className="shrink-0 w-11 h-11 rounded-full bg-white flex items-center justify-center text-accent">
            <Icon name="gift" size={24} />
          </span>
          {info.invitedCount > 0 ? (
            <p className="text-14 text-eye-purple leading-snug">
              친구 <span className="font-bold text-17">{info.invitedCount}</span>명이 가입해서
              <br />별 <span className="font-bold text-17">{info.starsEarned}</span>개를 받았어요
            </p>
          ) : (
            <p className="text-14 text-eye-purple leading-snug">
              아직 초대한 친구가 없어요
              <br />
              <span className="text-13 text-text-light">첫 친구가 가입하면 여기에 쌓여요</span>
            </p>
          )}
        </div>
        <p className="mt-4 text-17 font-bold text-eye-purple">친구 한 명 오면 별 {info.inviterStars}개</p>
        <p className="mt-1 text-13 text-text-light">링크로 들어와 가입한 친구도 별 {inviteeTotal}개를 받아요</p>
        <div className="mt-3">
          <InviteShareButtons code={info.code} inviteeTotalStars={inviteeTotal} surface="mypage" />
        </div>
      </div>
    </div>
  );
}
