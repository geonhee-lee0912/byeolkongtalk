"use client";

// 마이페이지 → 동의 관리. 민감정보 동의를 여기서 바로 끈다(개인정보보호법 제38조 ④ — 철회가 동의만큼 쉬워야 한다).
// 약관 동의를 거두는 건 탈퇴라 따로 끄기를 두지 않는다. 광고 알림 동의는 알림 설정 화면이 맡는다.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Dialog from "@/components/common/Dialog";
import OverlayCloseButton from "@/components/common/OverlayCloseButton";
import { appSupportsPush } from "@/lib/app-push";
import { useAppInfo } from "@/lib/use-app-info";
import { CONSENT_REQUIRED_EVENT } from "@/lib/consent/client";
import Icon from "@/components/common/Icon";

export default function ConsentManagePage() {
  const router = useRouter();
  const { ready } = useAppInfo();
  const [loaded, setLoaded] = useState(false);
  // /api/auth/me 의 consentRequired 에 sensitive 가 없으면 켜짐(조회 실패 시 빈 배열 → 켜짐으로 보인다)
  const [sensitiveOn, setSensitiveOn] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  // 끈 결과 — deleted: 대화도 지움 · pending: 거부는 기록됐고 삭제는 크론이 다시 한다
  const [done, setDone] = useState<"deleted" | "pending" | null>(null);
  const [failed, setFailed] = useState(false);

  // 비로그인은 마이페이지처럼 로그인으로 보낸다
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const me = await fetch("/api/auth/me", { cache: "no-store" })
        .then((x) => (x.ok ? x.json() : null))
        .catch(() => null);
      if (cancelled) return;
      if (!me?.isAuthenticated) {
        router.replace("/login?next=/mypage/consent");
        return;
      }
      const required: unknown = me.consentRequired;
      setSensitiveOn(!(Array.isArray(required) && required.includes("sensitive")));
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function refuse() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const r = await fetch("/api/consent/refuse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ screen: "mypage" }),
      });
      if (!r.ok) throw new Error("refuse_failed");
      const body = (await r.json().catch(() => null)) as { deletePending?: boolean } | null;
      setSensitiveOn(false);
      setDone(body?.deletePending ? "pending" : "deleted");
      setConfirming(false);
      // 동의 상태는 탭당 한 번만 읽는다(auth-sync) — 표식을 지우고 CONSENT_REQUIRED_EVENT 로 AuthBootstrap 이 /me 를 다시 읽어
      // 동의 필요 상태로 만든다. 이 화면(허용 목록)에선 동의 화면이 가려지고, [다시 동의하기]로 홈에 가면 뜬다
      try {
        sessionStorage.removeItem("byeolkong:auth-sync");
      } catch {}
      window.dispatchEvent(new CustomEvent(CONSENT_REQUIRED_EVENT, { detail: { missing: ["sensitive"] } }));
    } catch {
      setFailed(true);
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center py-8 w-full animate-fade-in break-keep wrap-anywhere">
      {/* 앱에선 앱 헤더(‹ + 동의 관리)와 겹쳐 숨긴다(web-only) */}
      <div className="web-only w-full max-w-md mx-auto px-5 mb-4">
        <Link href="/mypage" className="text-12 text-text-light">
          ‹ 내 정보
        </Link>
        <h1 className="mt-3 text-17 font-black">동의 관리</h1>
      </div>

      {loaded && (
        <div className="w-full max-w-md mx-auto px-5">
          <div className="bg-white rounded-2xl border border-lilac-mid/30 overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div>
                <p className="text-14 font-bold">민감정보 처리 동의</p>
                <p className="text-12 text-text-light mt-[3px] leading-normal">
                  {sensitiveOn ? "켜져 있어" : "꺼져 있어. 상담을 쓰려면 다시 동의해 줘"}
                </p>
              </div>
              {sensitiveOn ? (
                <button type="button" onClick={() => setConfirming(true)} className="btn btn-secondary btn-sm shrink-0">
                  동의 끄기
                </button>
              ) : (
                <button type="button" onClick={() => router.push("/")} className="btn btn-primary btn-sm shrink-0">
                  다시 동의하기
                </button>
              )}
            </div>
            {done && (
              <p className="px-4 pb-3.5 text-12 text-eye-purple">
                {done === "pending" ? "동의를 껐어. 저장된 상담 대화는 곧 지울게" : "동의를 껐어. 저장된 상담 대화는 지웠어"}
              </p>
            )}
            <div className="px-4 py-3.5 border-t border-lilac-mid/20">
              <p className="text-14 font-bold">이용약관 동의</p>
              <p className="text-12 text-text-light mt-[3px] leading-normal">
                약관 동의를 거두는 건 탈퇴야. 마이 맨 아래 &apos;회원 탈퇴&apos;에서 할 수 있어.
              </p>
            </div>
            {ready && appSupportsPush() && (
              <Link href="/mypage/notifications" className="flex items-center justify-between gap-3 px-4 py-3.5 border-t border-lilac-mid/20">
                <div>
                  <p className="text-14 font-bold">광고 알림 동의</p>
                  <p className="text-12 text-text-light mt-[3px] leading-normal">알림 설정에서 바꿀 수 있어</p>
                </div>
                <span className="shrink-0 inline-flex items-center text-12 font-bold text-accent">
                  알림 설정
                  <Icon name="chev_r" size={14} />
                </span>
              </Link>
            )}
          </div>
          {failed && <p className="mt-2 text-12 text-text-light">잘 안 됐어. 잠시 후 다시 시도해 줘.</p>}
        </div>
      )}

      {confirming && (
        <Dialog
          label="민감정보 동의 끄기 확인"
          role="alertdialog"
          dismissible={!busy}
          onClose={() => setConfirming(false)}
          z={50}
          widthClassName="max-w-xs"
          gutterClassName="px-5"
          backdropClassName="bg-night/50 backdrop-blur-sm"
        >
          <div className="bg-white rounded-2xl p-5 w-full max-w-xs break-keep wrap-anywhere">
            <p className="text-14 font-bold text-eye-purple mb-2">민감정보 동의를 끌래?</p>
            <p className="text-12 text-text-light leading-relaxed mb-4">
              끄면 저장된 상담 대화가 지워지고 되돌릴 수 없어. 다시 동의할 때까지 상담을 쓸 수 없어. 계정과 별은 그대로 남아.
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
                onClick={() => void refuse()}
                className="flex-1 py-2 rounded-xl bg-rose-500 text-white text-12 font-bold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                동의 끄기
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </main>
  );
}
