"use client";

// 친구 초대 페이지 — 링크로 들어온 친구에게 초대를 보여주고 코드를 쿠키에 남긴다(가입 라우트가 읽는다).
// 별은 동의까지 마친 뒤 서버가 준다. 이 화면은 보여주기만(설계 docs/superpowers/specs/2026-12-19-친구-초대-별-design.md).
import { useEffect, useState, useSyncExternalStore } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import AppleLoginButton from "@/components/auth/AppleLoginButton";
import { AppInstallCard } from "@/components/common/AppInstall";
import { useAppInfo } from "@/lib/use-app-info";
import { showAppleLogin } from "@/lib/auth/apple-login-flag";
import { getConsentStatus, subscribeConsentStatus } from "@/lib/consent/client";
import { REFERRAL_COOKIE, isValidReferralCode } from "@/lib/referral/code";
import { REFERRAL_MARKER_MAX_AGE_SEC } from "@/lib/constants";
import { inviteScreen } from "@/lib/referral/invite-screen";
import type { InviteView } from "@/lib/referral/referral";
import { trackUiEvent } from "@/lib/analytics/ui-events";

type InviteResponse = InviteView & { inviteeStars: number; welcomeStars: number };

export default function InvitePage() {
  const params = useParams<{ code: string }>();
  const code = String(params?.code ?? "");
  const consent = useSyncExternalStore(subscribeConsentStatus, getConsentStatus, () => "unknown" as const);
  const { ready, app } = useAppInfo();
  const [data, setData] = useState<InviteResponse | null>(null);
  // 불러오기 실패 — 초대 문구 없이 평소 가입 안내를 보여준다
  const [failed, setFailed] = useState(false);

  // 동의가 끝나(clear) 상태가 바뀌면 다시 불러온다 — 서버가 대기 지급을 다시 시도한다
  useEffect(() => {
    let alive = true;
    fetch(`/api/referral/invite?code=${encodeURIComponent(code)}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<InviteResponse>) : Promise.reject(new Error("bad"))))
      .then((d) => {
        if (!alive) return;
        setFailed(false);
        setData(d);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [code, consent === "clear"]);

  const view: InviteView | null = failed
    ? { codeValid: false, viewer: "guest", invited: "none" }
    : data;
  const screen = inviteScreen(view, consent);
  const inviteeStars = data?.inviteeStars ?? 0;
  const welcomeStars = data?.welcomeStars ?? 0;

  // 유효한 코드로 들어온 비회원일 때만 코드를 남긴다
  useEffect(() => {
    if (screen !== "invite" || !isValidReferralCode(code)) return;
    document.cookie = `${REFERRAL_COOKIE}=${code}; path=/; max-age=${REFERRAL_MARKER_MAX_AGE_SEC}; SameSite=Lax`;
  }, [screen, code]);

  const next = `/invite/${code}`;
  const showSignup = screen === "invite" || screen === "generic";

  return (
    <main className="relative flex flex-1 flex-col items-center px-5 pt-10 pb-[max(env(safe-area-inset-bottom),28px)] max-w-md mx-auto w-full min-h-dvh animate-fade-in">
      <div className="flex-1" aria-hidden />
      <Image src="/byeolkong-main.png" alt="별콩이" width={200} height={200} priority />

      {screen === "loading" && <p className="mt-6 text-text-light text-14">별콩이가 초대장을 펴는 중이야…</p>}

      {screen === "invite" && (
        <Copy
          title="친구가 별콩톡에 초대했어요"
          body={`지금 가입하면 별 ${inviteeStars}개를 더 받아요\n(가입 선물 ${welcomeStars}개와 함께)`}
        />
      )}
      {screen === "generic" && <Copy title="별콩톡에 어서 와" body={"가입하면 너의 사주와 대화 기록이\n안전하게 저장돼."} />}
      {screen === "member" && <Copy title="이미 별콩톡 회원이에요" body="초대 선물은 새로 가입하는 친구에게만 가요." />}
      {screen === "pending" && <Copy title="동의를 마치면 별이 들어와요" body="약관 동의를 마치면 초대 선물이 들어와요." />}
      {screen === "done" && (
        <Copy
          title={`초대 선물 별 ${inviteeStars}개가 들어왔어요`}
          body={`가입 선물 별 ${welcomeStars}개와 초대 선물 별 ${inviteeStars}개가 들어왔어요`}
        />
      )}

      {screen === "done" && <AppInstallCard slot="web_invite_done" />}

      <div className="flex-1" aria-hidden />

      {showSignup && (
        <>
          <a
            href={`/api/auth/login/kakao?next=${encodeURIComponent(next)}`}
            onClick={() => trackUiEvent("login_kakao_clicked", { meta: { surface: "invite_page" } })}
            className="mt-6 w-full flex items-center justify-center gap-2 h-13 rounded-xl bg-[#FEE500] text-[#3C1E1E] font-bold text-15 hover:brightness-95 active:scale-[0.98] transition"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M12 3C6.5 3 2 6.6 2 11c0 2.8 1.8 5.3 4.6 6.8L5.4 22l4.6-2.5c.7.1 1.4.1 2 .1 5.5 0 10-3.6 10-8S17.5 3 12 3z" />
            </svg>
            카카오로 계속하기
          </a>
          {ready && showAppleLogin(app) && (
            <AppleLoginButton next={next} surface="invite_page" className="mt-2.5" />
          )}
          <p className="mt-4 text-11 text-text-light text-center leading-relaxed">
            가입하면 약관 동의 화면이 나와. 미리 보기:{" "}
            <Link href="/terms" className="underline">
              이용약관
            </Link>
            {" · "}
            <Link href="/privacy" className="underline">
              개인정보처리방침
            </Link>
          </p>
        </>
      )}

      {(screen === "member" || screen === "done") && (
        <Link
          href="/"
          className="btn btn-primary btn-lg mt-6 w-full"
        >
          {screen === "done" ? "웹에서 계속하기" : "홈으로"}
        </Link>
      )}
    </main>
  );
}

function Copy({ title, body }: { title: string; body: string }) {
  return (
    <>
      <h1 className="mt-6 font-display text-22 text-eye-purple text-center">{title}</h1>
      <p className="mt-3 text-14 text-text-light text-center leading-relaxed whitespace-pre-line">{body}</p>
    </>
  );
}
