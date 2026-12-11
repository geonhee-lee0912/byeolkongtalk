"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import DualSajuPicker from "@/components/fortune/DualSajuPicker";
import FortuneGeneratingScreen from "@/components/fortune/FortuneGeneratingScreen";
import StarConfirmModal from "@/components/common/StarConfirmModal";
import FortuneRefundModal from "@/components/fortune/FortuneRefundModal";
import AlreadyOwnedModal from "@/components/fortune/AlreadyOwnedModal";
import RechargeSheet from "@/components/upsell/RechargeSheet";
import { RECHARGE_SOURCE } from "@/lib/analytics/recharge-source";
import { BIRTH_PROMPT_SURFACE } from "@/lib/analytics/birth-prompt-surface";
import { FORTUNE_CONFIG } from "@/lib/fortune/types";
import { handleConsentRequired } from "@/lib/consent/client";

type CompatKind = "compat" | "compat_social";

export default function CompatInput({ type }: { type: CompatKind }) {
  const router = useRouter();
  const cfg = FORTUNE_CONFIG[type];

  const [pending, setPending] = useState<{
    a: string;
    b: string;
    nameA: string;
    nameB: string;
  } | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needCharge, setNeedCharge] = useState(false);
  const [refunded, setRefunded] = useState(false);
  const [alreadyOwned, setAlreadyOwned] = useState<{ id: string } | null>(null);
  const [rechargeSheetOpen, setRechargeSheetOpen] = useState(false);

  // 더블탭/연속 클릭으로 인한 중복 POST 차단 — state 는 리렌더 후 반영이라 ref 로 동기 가드.
  const inFlightRef = useRef(false);
  const lastPairRef = useRef<{ a: string; b: string } | null>(null);

  // 별 차감 팝업 오픈 — 로그인 확인 후 잔액 조회
  const openConfirm = async (
    profileA: string,
    profileB: string,
    nameA: string,
    nameB: string
  ) => {
    setError(null);
    setNeedCharge(false);

    try {
      const me = await fetch("/api/auth/me", { cache: "no-store" });
      const data = me.ok ? await me.json() : null;
      if (!data?.isAuthenticated) {
        window.location.href = "/login?next=" + encodeURIComponent(`${cfg.href}/buy`);
        return;
      }
    } catch {
      window.location.href = "/login?next=" + encodeURIComponent(`${cfg.href}/buy`);
      return;
    }

    setPending({ a: profileA, b: profileB, nameA, nameB });
    setBalanceLoading(true);
    setBalance(null);
    try {
      const r = await fetch("/api/stars/balance", { cache: "no-store" });
      const d = r.ok ? await r.json() : null;
      setBalance(typeof d?.balance === "number" ? d.balance : 0);
    } catch {
      setBalance(0);
    } finally {
      setBalanceLoading(false);
    }
  };

  // 결제 확인 → 리포트 생성
  const handleGenerate = async (force = false) => {
    const pair = pending ? { a: pending.a, b: pending.b } : lastPairRef.current;
    if (!pair || inFlightRef.current) return;
    lastPairRef.current = pair;
    inFlightRef.current = true;
    setPending(null);
    setGenerating(true);
    setError(null);
    setNeedCharge(false);

    try {
      const res = await fetch("/api/fortune/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, profileA: pair.a, profileB: pair.b, force }),
      });
      if (!res.ok) {
        if (await handleConsentRequired(res)) {
          inFlightRef.current = false;
          setGenerating(false);
          return;
        }
        const data = await res.json().catch(() => ({}));
        inFlightRef.current = false;
        if (data?.code === "INSUFFICIENT_STARS") {
          setError("별이 모자라. 충전소에서 별을 채우고 다시 올래?");
          setNeedCharge(true);
        } else if (data?.refunded) {
          setRefunded(true);
        } else {
          setError(
            data?.error === "rate_limited"
              ? "조금만 천천히! 잠시 후 다시 시도해줄래?"
              : "궁합을 못 펼쳤어. 잠시 후 다시 시도해줄래?"
          );
        }
        setGenerating(false);
        return;
      }
      const data = await res.json();
      if (data.alreadyOwned && !force) {
        inFlightRef.current = false;
        setGenerating(false);
        setAlreadyOwned({ id: data.id });
        return;
      }
      window.dispatchEvent(new Event("byeolkong:balance-updated"));
      router.push(`/fortune/result?id=${data.id}`);
    } catch {
      inFlightRef.current = false;
      setError("연결이 잠시 흔들렸어. 다시 시도해줄래?");
      setGenerating(false);
    }
  };

  if (generating) {
    return <FortuneGeneratingScreen label={cfg.label} type={cfg.type} />;
  }

  const newPersonRelation = type === "compat_social" ? "friend" : "partner";
  const birthSurface =
    type === "compat_social" ? BIRTH_PROMPT_SURFACE.compatSocialPicker : BIRTH_PROMPT_SURFACE.compatPicker;

  return (
    // 궁합 고르기 페이지(/fortune/compat{,-social}/buy)의 <main> 안에 들어간다 — 설명과 나눴다(디자인 다듬기 묶음 4, 11-16)
    <div className="w-full flex-1 flex flex-col">
      <DualSajuPicker
        onConfirm={openConfirm}
        confirmLabel="궁합 보기"
        loading={balanceLoading && pending !== null}
        newPersonRelation={newPersonRelation}
        loginNext={`${cfg.href}/buy`} // 로그인·생일 입력 뒤 이 고르기 페이지로
        birthSurface={birthSurface}
        cost={cfg.cost}
      />

      {error && (
        <div className="mt-4 text-center px-5 max-w-md mx-auto">
          <p className="text-12 text-red-500">{error}</p>
          {needCharge && (
            <button
              type="button"
              onClick={() => setRechargeSheetOpen(true)}
              className="mt-1 inline-block text-12 text-accent underline"
            >
              별 충전하기
            </button>
          )}
        </div>
      )}

      {pending && (
        <StarConfirmModal
          cost={cfg.cost}
          balance={balance}
          loading={balanceLoading}
          title={`별 ${cfg.cost}개로 ${cfg.label} 볼까?`}
          subtitle={`${cfg.label} 리포트가 바로 만들어져`}
          confirmLabel="확인하고 궁합 보기"
          targetName={`${pending.nameA} · ${pending.nameB}`}
          surface={RECHARGE_SOURCE.compat}
          onConfirm={() => handleGenerate(false)}
          onCharge={() => setRechargeSheetOpen(true)}
          onClose={() => setPending(null)}
        />
      )}
      {/* 🔴 닫혀 있으면 마운트하지 않는다 — 시트는 useTossPayment 를 호출해서
          마운트만으로 /api/auth/me + 토스 SDK 초기화가 돈다. 상시 마운트하면
          공개 지면(사주 운세 설명 20개 등) 방문자 전원에게 그 비용이 걸린다. */}
      {rechargeSheetOpen && (
        <RechargeSheet
          open
          returnTo={`${cfg.href}/buy`}
          need={cfg.cost}
          balance={balance}
          source={RECHARGE_SOURCE.compat}
          onClose={() => setRechargeSheetOpen(false)}
        />
      )}

      {refunded && (
        <FortuneRefundModal cost={cfg.cost} label={cfg.label} onClose={() => setRefunded(false)} />
      )}

      {alreadyOwned && (
        <AlreadyOwnedModal
          label={cfg.label}
          cost={cfg.cost}
          onReview={() => {
            router.push(`/fortune/result?id=${alreadyOwned.id}&from=history`);
          }}
          onRegenerate={() => {
            setAlreadyOwned(null);
            void handleGenerate(true);
          }}
          onClose={() => setAlreadyOwned(null)}
        />
      )}
    </div>
  );
}
