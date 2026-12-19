"use client";

// 친구 초대 페이지 — 링크로 들어온 친구에게 초대를 보여준다. 코드 쿠키는 서버(/api/referral/invite)가 남긴다.
// 별은 동의까지 마친 뒤 서버가 준다. 이 화면은 보여주기만(설계 docs/superpowers/specs/2026-12-19-친구-초대-별-design.md).
// 링크 화면·가입 끝 화면 모양은 운영자 12-19 시안(docs/superpowers/specs/2026-12-19-친구-초대-화면-다듬기-design.md).
// 가입 끝 화면이 웰컴 별까지 한 번에 말하므로 이 페이지에선 웰컴 별 팝업을 띄우지 않는다(lib/welcome-popup.ts).
import { useEffect, useState, useSyncExternalStore } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import AppleLoginButton from "@/components/auth/AppleLoginButton";
import { AppInstallButton, useStoreOs } from "@/components/common/AppInstall";
import EmphasisText from "@/components/common/EmphasisText";
import { useAppInfo } from "@/lib/use-app-info";
import { showAppleLogin } from "@/lib/auth/apple-login-flag";
import { getConsentStatus, subscribeConsentStatus } from "@/lib/consent/client";
import { inviteScreen } from "@/lib/referral/invite-screen";
import type { InviteView } from "@/lib/referral/referral";
import Icon from "@/components/common/Icon";
import InviteShareButtons from "@/components/referral/InviteShareButtons";
import { trackUiEvent } from "@/lib/analytics/ui-events";

type InviteResponse = InviteView & { inviteeStars: number; welcomeStars: number; inviterStars: number };

/** 링크 화면 — 처음 온 친구에게 별콩톡에서 할 수 있는 것(문구는 운영자가 다듬을 수 있다) */
const PERKS = [
  { icon: "/icons/fortune/tarot_counsel.webp", title: "타로로 고민 상담", desc: "연애·관계 고민을 카드로 같이 풀어요" },
  { icon: "/icons/fortune/saju_2027.webp", title: "사주로 보는 2027년", desc: "내 한 해 흐름을 미리 봐요" },
  { icon: "/icons/fortune/daily.webp", title: "매일 아침 별 흐름", desc: "오늘의 운세를 매일 받아봐요" },
] as const;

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
  const finished = screen === "done" || screen === "joined";
  const storeOs = useStoreOs();

  // joined(방금 가입했는데 초대 기록 없음) — 웰컴 별이 실제로 들어왔을 때만 말한다(재가입은 웰컴 별이 막힌다)
  const [balance, setBalance] = useState<number | null>(null);
  useEffect(() => {
    if (screen !== "joined") return;
    let alive = true;
    fetch("/api/stars/balance", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { balance?: number } | null) => {
        if (alive && typeof d?.balance === "number") setBalance(d.balance);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [screen]);
  const welcomeArrived = welcomeStars > 0 && balance !== null && balance >= welcomeStars;

  // 가입 끝 화면의 안내 — 앱 받기를 그릴 수 있는 폰 웹이면 앱 안내, 아니면 인사
  const finishNote = !finished
    ? ""
    : storeOs
      ? `별콩톡 앱이 나왔어요.\n앱에서 같은 카카오로 로그인하면 ${screen === "done" ? `별 ${total}개 그대로예요.` : "이어서 쓸 수 있어요."}`
      : screen === "done"
        ? "만나서 반가워! 이 별로 상담이나 운세를 바로 볼 수 있어."
        : "";

  return (
    <main className="relative flex flex-1 flex-col items-center px-5 pt-6 pb-6 max-w-md mx-auto w-full animate-fade-in">
      <div className="flex-1" aria-hidden />
      {finished ? (
        <div className="relative w-28 h-28">
          <div className="absolute inset-0 bg-gold/30 rounded-full blur-lg scale-110" />
          <Image src="/byeolkong-joy.png" alt="별콩이" width={112} height={112} className="relative" priority />
        </div>
      ) : screen === "invite" ? (
        <Image src="/byeolkong-main.png" alt="별콩이" width={104} height={104} priority />
      ) : (
        <Image src="/byeolkong-main.png" alt="별콩이" width={160} height={160} priority />
      )}

      {screen === "loading" && <p className="mt-6 text-text-light text-14">별콩이가 초대장을 펴는 중이야…</p>}

      {screen === "invite" && (
        <>
          <h1 className="mt-4 font-display text-22 text-eye-purple text-center">친구가 별콩톡에 초대했어요</h1>
          <p className="mt-2 text-15 text-eye-purple text-center">
            <EmphasisText text={`지금 가입하면 **별 ${total}개**를 받아요`} />
          </p>
          <div className="card mt-6 w-full space-y-3.5">
            {PERKS.map((p) => (
              <div key={p.title} className="flex items-center gap-3">
                <Image src={p.icon} alt="" width={40} height={40} className="shrink-0 rounded-lg" />
                <div>
                  <p className="text-14 font-bold text-eye-purple">{p.title}</p>
                  <p className="text-12 text-text-light">{p.desc}</p>
                </div>
              </div>
            ))}
          </div>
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
      {finished && (
        <>
          <h1 className="mt-4 font-display text-22 text-eye-purple text-center">
            {screen === "done" ? `별 ${total}개를 받았어요` : "가입을 마쳤어요"}
          </h1>
          {screen === "done" ? (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <GiftPill label={`가입 선물 ${welcomeStars}`} />
              <GiftPill label={`친구 초대 선물 ${inviteeStars}`} />
            </div>
          ) : (
            <p className="mt-3 text-14 text-text-light text-center">
              {welcomeArrived ? `웰컴 별 ${welcomeStars}개가 들어왔어요` : "별콩톡에 온 걸 환영해"}
            </p>
          )}
          {finishNote && (
            <p className="mt-4 text-13 text-text-light text-center leading-relaxed whitespace-pre-line">{finishNote}</p>
          )}
        </>
      )}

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

      {/* 가입 끝 — 앱 받기·웹에서 계속하기를 맨 아래에 위아래로(운영자 12-19). 앱 받기를 못 그리면 웹 버튼이 주 버튼 */}
      {finished && (
        <div className="mt-6 w-full space-y-2">
          {storeOs && <AppInstallButton slot="web_invite_done" os={storeOs} />}
          <Link href="/" className={`btn ${storeOs ? "btn-secondary" : "btn-primary"} btn-lg`}>
            웹에서 계속하기
          </Link>
        </div>
      )}

      {screen === "member" && (
        <Link href="/" className="btn btn-primary btn-lg mt-6 w-full">
          홈으로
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

function GiftPill({ label }: { label: string }) {
  return (
    <span className="rounded-full bg-white shadow-card px-3 py-1.5 text-12 text-eye-purple flex items-center gap-1">
      <Icon name="star" size={14} />
      {label}
    </span>
  );
}
