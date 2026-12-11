"use client";

// 새 사람 사주 입력 모달 — FortuneSajuPicker/DualSajuPicker 공용 팝업.
// 포털·배경막·ESC·스크롤 잠금은 공통 Sheet(저장 중엔 닫기 불가).
import { useEffect, useRef, useState } from "react";
import Sheet from "@/components/common/Sheet";
import OverlayCloseButton from "@/components/common/OverlayCloseButton";
import Link from "next/link";
import ProfileForm, { type ProfilePayload } from "@/components/saju/ProfileForm";
import { profileSaveErrorMessage } from "@/components/saju/profile-save-error";
import Icon from "@/components/common/Icon";

export interface NewPersonModalProps {
  /** 새 사람 기본 관계 (지인 폼 initialRelation) */
  relation?: "family" | "friend" | "partner" | "other";
  /** 저장 성공 — /api/profiles 응답의 profile 객체(saju 포함)를 그대로 전달 */
  onSaved: (profile: any) => void;
  onClose: () => void;
  /** 저장이 401 일 때 로그인 후 돌아올 곳. 상품 href 를 넘긴다(없으면 지금 화면). */
  loginNext?: string;
}

export default function NewPersonModal({
  relation,
  onSaved,
  onClose,
  loginNext,
}: NewPersonModalProps) {
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // 🔴 401 은 "잠시 후 다시"로 안 풀린다 — 예전엔 비로그인이 궁합 구매 칸에서 폼을 다 채우고도 계속 실패했다.
  //    오류 줄에 로그인 링크를 단다(specs/2026-10-02-궁합-비로그인-막다른길-design.md §3-3).
  const [needLogin, setNeedLogin] = useState(false);
  const errRef = useRef<HTMLDivElement>(null);
  // 오류 줄은 저장 버튼 아래라 짧은 화면에선 가려진다(SelfSajuEditModal 과 같은 문제) — 뜰 때 보이는 곳으로 당긴다.
  useEffect(() => {
    if (err) errRef.current?.scrollIntoView({ block: "nearest" });
  }, [err]);

  if (typeof document === "undefined") return null;

  const handleSubmit = async (payload: ProfilePayload) => {
    setSaving(true);
    setErr(null);
    setNeedLogin(false);
    try {
      const res = await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setErr(profileSaveErrorMessage(res.status, body.error));
        setNeedLogin(res.status === 401);
        setSaving(false);
        return;
      }
      const data = await res.json();
      onSaved(data.profile);
      onClose();
    } catch {
      setErr("연결이 잠시 흔들렸어. 다시 시도해줄래?");
      setSaving(false);
    }
  };

  // 위 typeof document 가드 뒤라 window 접근이 SSR 에 닿지 않는다.
  const next = loginNext ?? window.location.pathname + window.location.search;

  return (
    <Sheet
      label="새 사람 사주 입력"
      onClose={onClose}
      dismissible={!saving}
      z={100}
      backdropClassName="bg-night/50 backdrop-blur-sm"
      panelClassName="bg-cream rounded-t-3xl sm:rounded-3xl border border-lilac-mid/30 shadow-float-up sm:shadow-modal max-h-[85vh] overflow-y-auto pb-[max(env(safe-area-inset-bottom),24px)] sm:pb-6"
    >
        {/* 머리는 내 사주 수정·지인 창과 같게 — 왼쪽 제목 + X, 스크롤해도 위에(디자인 다듬기 새 사람 창 N1, 운영자 11-21).
            예전엔 가운데 둥근 제목에 판 여백(p-6)이 폼 여백(px-5)과 겹쳐 입력칸이 좁았고, 맨 아래 큰 '취소' 버튼이 따로 있었다 */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 sticky top-0 bg-cream z-10">
          <h2 className="text-15 font-bold text-eye-purple">새 사람 사주 입력</h2>
          <OverlayCloseButton
            disabled={saving}
            aria-label="닫기"
            className="w-8 h-8 rounded-full flex items-center justify-center text-text-light hover:bg-lilac-soft/50 disabled:opacity-50"
          >
            <Icon name="close" size={18} />
          </OverlayCloseButton>
        </div>

        <ProfileForm
          mode="acquaintance"
          initialRelation={relation}
          submitLabel="저장하고 선택"
          loading={saving}
          onSubmit={handleSubmit}
        />

        {err && (
          <div ref={errRef} role="alert" className="text-center mt-3 px-5">
            <p className="text-12 text-red-500">{err}</p>
            {needLogin && (
              <Link
                href={`/login?next=${encodeURIComponent(next)}`}
                className="mt-1 inline-block text-12 text-accent underline"
              >
                다시 로그인하기
              </Link>
            )}
          </div>
        )}

    </Sheet>
  );
}
