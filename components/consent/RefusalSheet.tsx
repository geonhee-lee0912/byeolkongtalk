"use client";

// 동의 화면의 '동의하지 않으려면' 시트(설계 §6-4). 첫 버튼은 refusalPrimaryAction(lib/consent/client):
//  - refund(결제 이력 있음) · back(결제 없는 기존 회원): 계정·별은 그대로 남는다. 거부 확정(대화 삭제)은 확인 뒤 POST /api/consent/refuse
//  - cancel_signup(결제 없는 신규 회원): 계정이 남는다고 말하지 않는다 — 동의 없이 7일이 지나면 자동 삭제. [가입 취소] = 바로 탈퇴
// 1:1 문의·마이(탈퇴)는 동의 화면 밖(isGateExemptPath)이라 그리로 이동하면 동의 화면이 내려간다.
// 🔴 가입 취소는 마이 탈퇴(app/mypage/page.tsx handleWithdraw)와 같은 순서 — postToApp("auth.loggedOut") 를 빠뜨리지 않는다.
import { clearSajuTalkDraft } from "@/lib/saju/talk/entry";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Sheet from "@/components/common/Sheet";
import Dialog from "@/components/common/Dialog";
import OverlayCloseButton from "@/components/common/OverlayCloseButton";
import { postToApp } from "@/lib/app-context";
import { clearPendingDraw } from "@/lib/tarot/pending-draw";
import { refusalPrimaryAction, supportPrefillUrl, type ConsentContext } from "@/lib/consent/client";
import { CONSENT_SHEET_Z } from "./DocSheet";

const FAIL = "잘 안 됐어. 잠시 후 다시 시도해 줘.";

export default function RefusalSheet({
  context,
  onClose,
  onSignedOut,
}: {
  context: ConsentContext;
  onClose: () => void;
  /** 가입 취소(탈퇴)를 마쳤다 — 부르는 쪽이 동의 상태를 지운다 */
  onSignedOut: () => void;
}) {
  const router = useRouter();
  const action = refusalPrimaryAction(context);
  const [confirm, setConfirm] = useState<"cancel_signup" | "refuse" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 거부 결과 — deleted: 대화도 지움 · pending: 거부는 기록됐고 삭제는 크론이 다시 한다
  const [refused, setRefused] = useState<"deleted" | "pending" | null>(null);

  async function cancelSignup() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      // from — 탈퇴 원장에 '동의 화면 가입 취소'로 남긴다(어드민이 따로 센다)
      const r = await fetch("/api/auth/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from: "consent_gate" }),
      }).catch(() => null);
      if (r?.ok) {
        // 앱 안이면 앱도 로그아웃(기기 토큰 정리) — 서버 쪽 앱 토큰은 회원 삭제로 이미 지워졌다
        postToApp("auth.loggedOut");
        localStorage.removeItem("byeolkong_user");
        localStorage.removeItem("byeolkong_token");
        // 입구 반반 때 남은 진행 저장(고민 원문)도 지운다(공용 기기 — lib/tarot/pending-draw.ts)
        clearPendingDraw(localStorage);
        sessionStorage.removeItem("byeolkong:auth-sync");
        clearSajuTalkDraft(sessionStorage);
        window.dispatchEvent(new CustomEvent("byeolkong:user-updated"));
        onSignedOut();
        router.replace("/");
        return;
      }
      const d = await r?.json().catch(() => ({}));
      setConfirm(null);
      setError((d as { error?: string } | undefined)?.error || FAIL);
    } finally {
      setBusy(false);
    }
  }

  async function refuse() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/consent/refuse", { method: "POST" }).catch(() => null);
      setConfirm(null);
      if (r?.ok) {
        const body = (await r.json().catch(() => null)) as { deletePending?: boolean } | null;
        setRefused(body?.deletePending ? "pending" : "deleted");
      }
      else setError(FAIL);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {/* 가입 취소 확인 중엔 시트를 내리고 확인창만 남긴다 — [취소]면 시트가 다시 뜬다 */}
      {confirm !== "cancel_signup" && (
        <Sheet label="동의하지 않으면" onClose={onClose} dismissible={!busy} z={CONSENT_SHEET_Z}>
          <div className="break-keep wrap-anywhere">
            <p className="font-display text-17 text-eye-purple text-center">동의하지 않으면</p>
            <ul className="card-inner mt-4 list-disc pl-8 space-y-1.5 text-13 text-eye-purple leading-relaxed">
              <li>상담을 쓸 수 없어</li>
              {action === "cancel_signup" ? (
                <>
                  <li>가입 취소를 누르면 계정이 바로 지워져</li>
                  <li>동의하지 않고 7일이 지나면 계정이 자동으로 지워져</li>
                </>
              ) : (
                <>
                  <li>계정과 별은 그대로 남아. 나중에 동의하면 이어서 쓸 수 있어</li>
                  {action === "refund" && <li>남은 유료 별은 환불받을 수 있어</li>}
                  <li>가입·출석·보너스로 받은 무료 별은 환불되지 않아</li>
                </>
              )}
            </ul>

            {refused && (
              <p className="mt-3 text-13 text-text-light text-center">
                {refused === "pending"
                  ? "동의하지 않음으로 기록했어. 저장된 상담 대화는 곧 지울게"
                  : "동의하지 않음으로 기록했어. 저장된 상담 대화는 지웠어"}
              </p>
            )}
            {error && <p className="mt-3 text-12 text-text-light text-center">{error}</p>}

            {action === "refund" && (
              <Link href={supportPrefillUrl()} className="btn btn-primary btn-lg mt-5">
                환불 요청하기
              </Link>
            )}
            {action === "cancel_signup" && (
              <button type="button" disabled={busy} onClick={() => setConfirm("cancel_signup")} className="btn btn-primary btn-lg mt-5">
                가입 취소
              </button>
            )}
            <OverlayCloseButton
              disabled={busy}
              className={`btn ${action === "back" ? "btn-primary mt-5" : "btn-secondary mt-2"} btn-lg`}
            >
              돌아가서 동의하기
            </OverlayCloseButton>

            {/* 큰 버튼 두 개 아래, 되돌리기 어려운 둘은 같은 무게의 글자 링크로 한 줄에 */}
            {action !== "cancel_signup" && (
              <div className="mt-5 pt-4 border-t border-lilac-mid/30">
                <div className="flex items-center justify-center gap-3 text-13 text-text-light">
                  {!refused && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirm("refuse")}
                        className="underline underline-offset-2 disabled:opacity-50"
                      >
                        동의하지 않기
                      </button>
                      <span aria-hidden className="h-3 w-px bg-lilac-mid" />
                    </>
                  )}
                  <Link href="/mypage" className="underline underline-offset-2">
                    탈퇴하기
                  </Link>
                </div>
              </div>
            )}
          </div>
        </Sheet>
      )}

      {confirm && (
        <Dialog
          label={confirm === "refuse" ? "동의하지 않기 확인" : "가입 취소 확인"}
          role="alertdialog"
          dismissible={!busy}
          onClose={() => setConfirm(null)}
          z={106}
          widthClassName="max-w-xs"
          gutterClassName="px-5"
        >
          <div className="bg-white rounded-2xl p-5 w-full max-w-xs break-keep wrap-anywhere">
            <p className="text-14 font-bold text-eye-purple mb-2">
              {confirm === "refuse" ? "동의하지 않을래?" : "가입을 취소할까?"}
            </p>
            <p className="text-12 text-text-light leading-relaxed mb-4">
              {confirm === "refuse"
                ? "동의하지 않으면 저장된 상담 대화가 지워져. 지운 대화는 되돌릴 수 없어. 계정과 별은 그대로 남아."
                : "계정과 받은 별이 바로 지워지고, 되돌릴 수 없어."}
            </p>
            <div className="flex gap-2">
              <OverlayCloseButton
                disabled={busy}
                className="flex-1 py-2 rounded-xl border border-lilac-mid text-eye-purple text-12"
              >
                취소
              </OverlayCloseButton>
              <button
                type="button"
                disabled={busy}
                onClick={() => void (confirm === "refuse" ? refuse() : cancelSignup())}
                className="flex-1 py-2 rounded-xl bg-rose-500 text-white text-12 font-bold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {confirm === "refuse" ? "동의하지 않기" : "가입 취소"}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
