"use client";

// 친구 초대 페이지 — 링크로 들어온 친구에게 초대를 보여준다. 코드 쿠키는 서버(/api/referral/invite)가 남긴다.
// 별은 동의까지 마친 뒤 서버가 준다. 이 화면은 보여주기만(설계 docs/superpowers/specs/2026-12-19-친구-초대-별-design.md).
import { useEffect, useState, useSyncExternalStore } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import AppleLoginButton from "@/components/auth/AppleLoginButton";
import { AppInstallCard } from "@/components/common/AppInstall";
import { useAppInfo } from "@/lib/use-app-info";
import { showAppleLogin } from "@/lib/auth/apple-login-flag";
import { getConsentStatus, subscribeConsentStatus } from "@/lib/consent/client";
import { inviteScreen } from "@/lib/referral/invite-screen";
import type { InviteView } from "@/lib/referral/referral";
import Icon from "@/components/common/Icon";
import InviteShareButtons from "@/components/referral/InviteShareButtons";
import { trackUiEvent } from "@/lib/analytics/ui-events";

type InviteResponse = InviteView & { inviteeStars: number; welcomeStars: number; inviterStars: number };

export default function InvitePage() {
  const params = useParams<{ code: string }>();
  const code = String(params?.code ?? "");
  const consent = useSyncExternalStore(subscribeConsentStatus, getConsentStatus, () => "unknown" as const);
  const { ready, app } = useAppInfo();
  const [data, setData] = useState<InviteResponse | null>(null);
  // 불러오기 실패 — 초대 문구 없이 평소 가입 안내를 보여준다
  const [failed, setFailed] = useState(false);
  // 이 화면에서 막 가입하고 돌아왔는가 — AuthBootstrap 이 곧 쿼리를 지우므로 첫 렌더 값을 붙잡아 둔다
  const sp = useSearchParams();
  const [justSignedUp] = useState(() => sp.get("login") === "success" && sp.get("welcome") === "1");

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
        // 이미 불러온 화면이 있으면 그대로 둔다 — 아직 아무것도 없을 때만 평소 안내로
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [code, consent === "clear"]);

  const view: InviteView | null =
    failed && !data ? { codeValid: false, viewer: "guest", invited: "none" } : data;
  const screen = inviteScreen(view, consent, justSignedUp);
  const inviteeStars = data?.inviteeStars ?? 0;
  const welcomeStars = data?.welcomeStars ?? 0;
  const inviterStars = data?.inviterStars ?? 0;
  const total = welcomeStars + inviteeStars;

  const next = `/invite/${code}`;
  const showSignup = screen === "invite" || screen === "generic";

  return (
    <main className="relative flex flex-1 flex-col items-center px-5 pt-6 pb-6 max-w-md mx-auto w-full animate-fade-in">
      <div className="flex-1" aria-hidden />
      <Image src="/byeolkong-main.png" alt="별콩이" width={160} height={160} priority />

      {screen === "loading" && <p className="mt-6 text-text-light text-14">별콩이가 초대장을 펴는 중이야…</p>}

      {screen === "invite" && (
        <>
          <h1 className="mt-6 font-display text-22 text-eye-purple text-center">친구가 별콩톡에 초대했어요</h1>
          <p className="mt-3 font-display text-[2.25rem] text-eye-purple text-center leading-tight">
            <Icon name="star" size={32} className="inline align-[-4px] mr-1" />별 {total}개
          </p>
          <p className="mt-2 text-14 text-text-light text-center leading-relaxed">
            지금 가입하면 가입 선물 {welcomeStars}개 + 초대 선물 {inviteeStars}개
          </p>
        </>
      )}
      {screen === "self" && (
        <Copy
          title="내 초대 링크예요"
          body={`친구가 이 링크로 들어와 가입하면\n친구는 별 ${total}개, 나는 별 ${inviterStars}개를 받아요`}
        />
      )}
      {screen === "generic" && <Copy title="별콩톡에 어서 와" body={"가입하면 너의 사주와 대화 기록이\n안전하게 저장돼."} />}
      {screen === "member" && <Copy title="이미 별콩톡 회원이에요" body="초대 선물은 새로 가입하는 친구에게만 가요." />}
      {screen === "pending" && <Copy title="동의를 마치면 별이 들어와요" body="약관 동의를 마치면 초대 선물이 들어와요." />}
      {screen === "done" && (
        <Copy
          title="초대로 가입을 마쳤어요"
          body={`초대 선물 별 ${inviteeStars}개도 들어왔어요`}
        />
      )}

      {screen === "joined" && <Copy title="가입을 마쳤어요" body="별콩톡에 온 걸 환영해" />}

      {(screen === "done" || screen === "joined") && <AppInstallCard slot="web_invite_done" />}

      <div className="flex-1" aria-hidden />

      {screen === "self" && (
        <div className="mt-6 w-full">
          <InviteShareButtons code={code} inviteeTotalStars={total} surface="invite_self" />
        </div>
      )}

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

      {(screen === "member" || screen === "joined" || screen === "done") && (
        <Link
          href="/"
          className="btn btn-primary btn-lg mt-6 w-full"
        >
          {screen === "done" || screen === "joined" ? "웹에서 계속하기" : "홈으로"}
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
