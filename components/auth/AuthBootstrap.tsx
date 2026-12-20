"use client";

// 1) 카카오 OAuth 콜백 (?login=success) 감지 → localStorage 갱신
// 2) 모든 진입 시 서버 세션과 localStorage 를 sync.
//    쿠키 만료(1년) / 유저 DB 삭제 / 카카오 unlink 후엔 서버는 unauthenticated 인데
//    localStorage 만 살아있을 수 있음 → 클라가 "로그인됨" 으로 오인하다 401.
//    진입 시 한 번 검증해서 정리.
//
// 동작 위치: root layout 에 마운트되어 모든 라우트에서 한 번만 실행됨.
// 4) 동의 화면(설계 2026-12-10 §6-2) — me 의 consentRequired 가 있거나 AI·별 API 가 403 consent_required 를 주면
//    (window 이벤트 byeolkong:consent-required) 허용 목록 밖 화면에서 ConsentGate 를 덮는다. 상태는 /start 도 읽는다(lib/consent/client).

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ACQ_COOKIE, ACQ_KEYS, buildAcqPayload } from "@/lib/acquisition";
import { shouldShowWelcomePopup } from "@/lib/welcome-popup";
import WelcomeStarsModal from "@/components/start/WelcomeStarsModal";
import ConsentGate from "@/components/consent/ConsentGate";
import { CONSENT_VERSIONS } from "@/lib/consent/versions";
import {
  CONSENT_REQUIRED_EVENT,
  getConsentStatus,
  isGateExemptPath,
  setConsentStatus,
  subscribeConsentStatus,
  type ConsentContext,
  type ConsentStatus,
} from "@/lib/consent/client";

const SYNC_FLAG = "byeolkong:auth-sync";
// 로그인 sync 결과에 동의 버전을 붙인다 — 버전이 바뀌면(이 기능 배포 포함) 예전 표시로 건너뛰지 않고 me 를 한 번 다시 본다.
// 동의가 남아 있으면 표시를 아예 두지 않는다 — 새로고침마다 me 를 다시 봐서 동의 화면이 사라지지 않게(동의를 마치면 그때 둔다).
const SYNC_AUTHED = `authed:${Object.values(CONSENT_VERSIONS).join(",")}`;
// 웰컴 별 팝업을 동의 뒤로 미뤄 둔 표시 — URL 의 welcome 파라미터는 콜백 정리로 곧 지워지니 새로고침에도 남게 탭 저장소에 둔다
const WELCOME_PENDING = "byeolkong:welcome-pending";
// me 에 맥락이 없을 때 — 약관 바뀜 안내는 보이는 쪽으로 둔다(기존 회원에게 개정 안내를 빠뜨리지 않게)
const NO_CONTEXT: ConsentContext = { isNewMember: false, hasPayments: false, adConsented: false, termsChanged: true };

function clearAuthLocalStorage() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("byeolkong_user");
  localStorage.removeItem("byeolkong_token");
  window.dispatchEvent(new CustomEvent("byeolkong:user-updated"));
}

function setAuthLocalStorage(user: unknown) {
  if (typeof window === "undefined") return;
  localStorage.setItem("byeolkong_user", JSON.stringify(user));
  localStorage.setItem("byeolkong_token", "kakao");
  window.dispatchEvent(new CustomEvent("byeolkong:user-updated"));
}

export default function AuthBootstrap() {
  const router = useRouter();
  const sp = useSearchParams();
  const pathname = usePathname();
  const handledRef = useRef(false);
  const welcomeRef = useRef(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  // 동의 화면 — null 이면 안 띄운다. 상태(unknown/pending/clear)는 /start 와 나눠 쓰는 저장소에도 알린다
  const [consent, setConsent] = useState<ConsentContext | null>(null);
  const consentStatus = useSyncExternalStore<ConsentStatus>(subscribeConsentStatus, getConsentStatus, () => "unknown");
  // 동의 화면 때문에 막힌 요청이 있었다 — 그 화면은 실패 상태로 멈춰 있으니 동의 뒤 다시 읽는다
  const blockedRef = useRef(false);

  const openConsent = useCallback((ctx: ConsentContext) => {
    try {
      sessionStorage.removeItem(SYNC_FLAG);
    } catch {}
    setConsent(ctx);
    setConsentStatus("pending");
  }, []);
  const clearConsent = useCallback(() => {
    setConsent(null);
    setConsentStatus("clear");
  }, []);

  // 3) 가입 직후 웰컴 별 팝업 — 앱·웹 어느 화면으로 돌아와도 1회(/start 는 자기 팝업).
  //    아래 콜백 정리가 welcome 파라미터를 지우기 전, 마운트 때의 값으로 뜻(WELCOME_PENDING)을 잡아 둔다.
  //    재가입은 웰컴 별이 막히므로 실제 잔액을 읽어 들어왔을 때만 띄운다(lib/welcome-popup.ts).
  //    동의 화면이 떠 있으면 동의를 마친 뒤에 띄운다(설계 §6-2) — 아래 판정 effect 가 동의 상태를 기다린다.
  const welcomePathRef = useRef(pathname);
  const welcomeDecidedRef = useRef(false);
  const [welcomeBalance, setWelcomeBalance] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    if (welcomeRef.current) return;
    welcomeRef.current = true;
    welcomePathRef.current = pathname;
    let intent = false;
    try {
      if (sp.get("login") === "success" && sp.get("welcome") === "1" && pathname !== "/start") {
        sessionStorage.setItem(WELCOME_PENDING, "1");
      }
      intent = sessionStorage.getItem(WELCOME_PENDING) === "1";
    } catch {}
    if (!intent) return;
    fetch("/api/stars/balance", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { balance?: number } | null) => setWelcomeBalance(typeof d?.balance === "number" ? d.balance : null))
      .catch(() => setWelcomeBalance(null));
  }, [sp, pathname]);

  useEffect(() => {
    if (welcomeBalance === undefined || consentStatus === "unknown" || welcomeDecidedRef.current) return;
    const consentPending = consentStatus === "pending";
    // 판정하는 순간의 로그인 — 동의를 기다리다 가입 취소·로그아웃·탈퇴하면 상태가 clear 로 바뀌어 여기로 다시 온다
    let loggedIn = false;
    try {
      loggedIn = !!localStorage.getItem("byeolkong_user");
    } catch {}
    const show = shouldShowWelcomePopup({
      login: "success",
      welcome: "1",
      pathname: welcomePathRef.current,
      balance: welcomeBalance,
      consentPending,
      loggedIn,
    });
    if (!show && consentPending) return; // 동의를 마치면 다시 본다
    welcomeDecidedRef.current = true;
    try {
      sessionStorage.removeItem(WELCOME_PENDING);
    } catch {}
    if (show) setWelcomeOpen(true);
  }, [welcomeBalance, consentStatus]);

  // AI·별 API 가 403 consent_required 를 줬다(lib/consent/client handleConsentRequired) — me 로 맥락을 받아 동의 화면을 연다.
  // me 를 못 읽어도 서버가 막았으니 연다(맥락은 기본값: 기존 회원·결제 없음).
  useEffect(() => {
    const onRequired = () => {
      blockedRef.current = true;
      if (getConsentStatus() === "pending") return;
      fetch("/api/auth/me", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { consentRequired?: unknown[]; consentContext?: ConsentContext } | null) => {
          if (!data) openConsent(NO_CONTEXT);
          else if (Array.isArray(data.consentRequired) && data.consentRequired.length > 0) {
            openConsent(data.consentContext ?? NO_CONTEXT);
          }
        })
        .catch(() => openConsent(NO_CONTEXT));
    };
    window.addEventListener(CONSENT_REQUIRED_EVENT, onRequired);
    return () => window.removeEventListener(CONSENT_REQUIRED_EVENT, onRequired);
  }, [openConsent]);

  // 동의 화면이 남은 채 로그아웃·탈퇴했다(마이는 동의 화면 밖) — 다음 화면에서 남의 동의 화면이 뜨지 않게 지운다
  useEffect(() => {
    if (!consent) return;
    const check = () => {
      let hasLocal = false;
      try {
        hasLocal = !!localStorage.getItem("byeolkong_user");
      } catch {}
      if (!hasLocal) clearConsent();
    };
    check();
    window.addEventListener("byeolkong:user-updated", check);
    return () => window.removeEventListener("byeolkong:user-updated", check);
  }, [consent, pathname, clearConsent]);

  const completeConsent = () => {
    try {
      sessionStorage.setItem(SYNC_FLAG, SYNC_AUTHED);
    } catch {}
    // 막힌 요청이 있었으면 화면을 다시 읽어 하던 걸 잇는다(웰컴 팝업 뜻은 탭 저장소에 남아 다시 읽은 뒤 뜬다)
    if (blockedRef.current) {
      window.location.reload();
      return;
    }
    // 동의 저장이 초대 별을 줄 수 있다(POST /api/consent) — 헤더 잔액 칩을 다시 받게 한다
    window.dispatchEvent(new Event("byeolkong:balance-updated"));
    clearConsent();
  };

  const signedOut = () => {
    welcomeDecidedRef.current = true; // 지운 계정에 웰컴 팝업을 띄우지 않는다
    try {
      sessionStorage.removeItem(WELCOME_PENDING);
    } catch {}
    clearConsent();
  };

  // first-touch 유입 캡처: utm/fbclid 가 있고 아직 acq 쿠키가 없으면 1회 기록.
  // 쿠키가 이미 있으면 덮어쓰지 않음(first-touch 보존). 오가닉(파라미터 없음)은 무시.
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.cookie.includes(`${ACQ_COOKIE}=`)) return;

    const params: Record<string, string | undefined> = {};
    for (const k of ACQ_KEYS) params[k] = sp.get(k) ?? undefined;
    const payload = buildAcqPayload(params);
    if (!payload) return;

    // 보조 신호
    payload.first_seen_at = new Date().toISOString();
    payload.capture = "client";
    // 랜딩 종류: 전용 v 파라미터만 (2026-07-26 P2-8b: /start utm_content 폴백 제거 —
    // utm_content 는 소재명 전용이라 폴백이 landing_variant 를 오염시킴. 현행 광고는 전부 v= 사용)
    const lv = sp.get("v");
    if (lv) payload.landing_variant = lv;
    try {
      if (document.referrer) payload.referrer = document.referrer.slice(0, 200);
    } catch {}
    const fbc = document.cookie
      .split("; ")
      .find((c) => c.startsWith("_fbc="))
      ?.split("=")[1];
    if (fbc) payload.fbc = decodeURIComponent(fbc);

    const value = encodeURIComponent(JSON.stringify(payload));
    // 30일, 로그인 왕복(same-site 네비게이션)에 실려 서버로 감. httpOnly 아님(클라 기록).
    document.cookie = `${ACQ_COOKIE}=${value}; path=/; max-age=${60 * 60 * 24 * 30}; SameSite=Lax`;
  }, [sp]);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const login = sp.get("login");
    const isCallback = login === "success";

    // sessionStorage flag — 같은 탭 중복 sync 방지 (callback 케이스는 강제 갱신).
    // 지난 sync 결과("authed"|"anon")가 현재 localStorage 와 일치할 때만 스킵 —
    // 어긋나 있으면(콜백 직후 이동으로 sync 가 끊긴 경우 등) 재동기화로 자가 치유.
    if (!isCallback && typeof window !== "undefined") {
      const prev = sessionStorage.getItem(SYNC_FLAG);
      let hasLocal = false;
      try {
        hasLocal = !!localStorage.getItem("byeolkong_user");
      } catch {}
      const consistent =
        (prev === SYNC_AUTHED && hasLocal) || (prev === "anon" && !hasLocal);
      if (consistent) {
        setConsentStatus("clear");
        return;
      }
    }

    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (typeof window === "undefined") return;
        const authed = !!(data?.isAuthenticated && data.user);
        const consentPending =
          authed && Array.isArray(data.consentRequired) && data.consentRequired.length > 0;
        if (consentPending) sessionStorage.removeItem(SYNC_FLAG);
        else sessionStorage.setItem(SYNC_FLAG, authed ? SYNC_AUTHED : "anon");

        if (authed) {
          setAuthLocalStorage(data.user);
        } else {
          // 서버 unauthenticated. localStorage 에 user 가 남아있으면 정리
          if (localStorage.getItem("byeolkong_user")) {
            clearAuthLocalStorage();
            window.dispatchEvent(new CustomEvent("byeolkong:session-expired"));
          }
        }
        if (consentPending) openConsent(data.consentContext ?? NO_CONTEXT);
        else setConsentStatus("clear");
      })
      .catch(() => {
        // 네트워크 에러는 swallow — 세션 갱신 실패해도 기존 상태 유지(동의는 서버가 API 에서 다시 막는다)
        setConsentStatus("clear");
      })
      .finally(() => {
        if (!isCallback) return;
        // 콜백 파라미터 정리 전에 이미 다른 페이지로 이동했다면(/start 자동 진행 등)
        // stale pathname 으로 replace 하면 사용자를 도로 끌어온다 — 건너뛴다.
        if (window.location.pathname !== pathname) return;
        // /start 는 login/welcome 파라미터를 스스로 소비·정리한다(웰컴 팝업/자동 진행).
        // 여기서 먼저 지우면 Suspense 하이드레이션 타이밍에 따라 팝업이 유실된다.
        if (pathname === "/start") return;
        const params = new URLSearchParams(sp.toString());
        params.delete("login");
        params.delete("welcome");
        params.delete("migrated");
        params.delete("reason");
        const qs = params.toString();
        // #자리는 남긴다 — 로그인 뒤 돌아온 곳의 칸(홈 배너 → /mypage#invite)이 정리에 지워지지 않게
        router.replace(`${qs ? `${pathname}?${qs}` : pathname}${window.location.hash}`);
      });
  }, [sp, pathname, router, openConsent]);

  return (
    <>
      {consent && !isGateExemptPath(pathname) && (
        <ConsentGate context={consent} onComplete={completeConsent} onSignedOut={signedOut} />
      )}
      {welcomeOpen && <WelcomeStarsModal onStart={() => setWelcomeOpen(false)} />}
    </>
  );
}
