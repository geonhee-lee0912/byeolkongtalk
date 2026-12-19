// 웰컴 별 팝업을 띄울지 — 가입 직후 1회, /start 밖(앱·웹 어느 화면이든). 계약은 welcome-popup.test.ts.
// welcome=1 은 "새 회원"일 뿐이라(재가입은 웰컴 별이 막힌다) 실제 잔액이 웰컴 별만큼 있을 때만 "도착"이라 말한다.
import { WELCOME_BONUS_STARS } from "./constants";

export function shouldShowWelcomePopup(p: {
  login: string | null;
  welcome: string | null;
  pathname: string;
  balance: number | null;
  /** 동의 화면을 띄워야 하는 동안 — 동의를 마친 뒤에 띄운다(설계 §6-2) */
  consentPending: boolean;
  /** 판정하는 순간 아직 로그인돼 있는가 — 동의를 기다리다 가입 취소·로그아웃·탈퇴했으면 띄우지 않는다 */
  loggedIn: boolean;
}): boolean {
  if (p.login !== "success" || p.welcome !== "1") return false;
  if (!p.loggedIn) return false;
  if (p.consentPending) return false;
  if (p.pathname === "/start") return false; // /start 는 자기 팝업(app/start/page.tsx)
  // 초대 페이지는 가입 끝 화면이 웰컴 별·초대 선물·앱 받기를 한 번에 말한다(app/invite/[code]/page.tsx)
  if (p.pathname.startsWith("/invite/")) return false;
  return typeof p.balance === "number" && p.balance >= WELCOME_BONUS_STARS;
}
