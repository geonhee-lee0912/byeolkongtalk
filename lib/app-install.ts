// 웹 '앱 받기'(홈 띠 · 결과 카드) — 문구·자리·기기 판정·스토어 링크·홈 띠 7일 숨김. 순수 함수.
// 설계 docs/superpowers/specs/2026-12-14-웹-앱받기-배너-design.md
import { parseAppUserAgent } from "./app-bridge/protocol.ts";

/** 세 자리 같은 글(운영자 2026-12-14) */
export const APP_INSTALL_COPY = {
  title: "별콩톡 앱이 나왔어",
  sub: "매일 아침 별 흐름, 앱으로 받아봐",
  cta: "앱 받기",
} as const;

/** 스토어 링크의 출처 표시(App Store ct · 플레이 utm_campaign)와 누름 기록 meta.slot 에 같이 쓴다 */
export type AppInstallSlot = "web_home" | "web_tarot_result" | "web_fortune_result" | "web_invite_done";
export type StoreOs = "ios" | "android";

/** App Store Connect 캠페인 링크의 제공자 토큰(pt) — 운영자가 만든 캠페인 링크에서 받은 값(설계 4-4).
 *  개발자 계정 번호라 캠페인마다 같고, 누구나 보는 공개 링크에 실리는 값이라 키가 아니다. 비우면 캠페인 없이 앱 링크만 쓴다 */
export const APP_STORE_CAMPAIGN_PT = "129704696";

const APP_STORE_ID = "6838188783"; // mobile/eas.json ascAppId(운영 앱)
const PLAY_PACKAGE = "com.byeolkongtalk.app"; // 운영 번들 — 개발용 .dev 로 보내면 안 된다

/** 이 브라우저의 스토어. 우리 앱 웹뷰·PC·데스크톱 UA 로 오는 요즘 아이패드는 null(배너를 그리지 않는다) */
export function storeTarget(ua: string): StoreOs | null {
  if (parseAppUserAgent(ua)) return null;
  if (/iPhone|iPod|iPad/.test(ua)) return "ios";
  if (/Android/.test(ua)) return "android";
  return null;
}

export function storeUrl(os: StoreOs, slot: AppInstallSlot, pt: string = APP_STORE_CAMPAIGN_PT): string {
  if (os === "ios") {
    return pt
      ? `https://apps.apple.com/app/apple-store/id${APP_STORE_ID}?pt=${encodeURIComponent(pt)}&ct=${slot}&mt=8`
      : `https://apps.apple.com/app/id${APP_STORE_ID}`;
  }
  const referrer = encodeURIComponent(`utm_source=web&utm_medium=banner&utm_campaign=${slot}`);
  return `https://play.google.com/store/apps/details?id=${PLAY_PACKAGE}&referrer=${referrer}`;
}

/** 홈 띠 숨김 — 저장값 = 숨김이 끝나는 시각(ms). ✕ 또는 '앱 받기'를 누르면 7일 */
export const STRIP_HIDE_KEY = "byeolkong:app_install_strip_until";
export const STRIP_HIDE_MS = 7 * 24 * 60 * 60 * 1000;

/** 저장소를 꺼내는 함수를 받는다 — 막힌 브라우저는 localStorage 를 읽는 순간 던지므로 꺼내기까지 try 안에서(lib/home-banner-views.ts 관행).
 *  던지거나 값이 깨졌으면 숨기지 않는다(보이는 쪽) */
export function isStripHidden(getStore: () => Pick<Storage, "getItem">, now: number): boolean {
  try {
    const until = Number(getStore().getItem(STRIP_HIDE_KEY));
    return Number.isFinite(until) && now < until;
  } catch {
    return false;
  }
}

/** 저장이 막히면 아무것도 안 한다 — 화면에선 이번 방문에만 치운다 */
export function hideStrip(getStore: () => Pick<Storage, "setItem">, now: number): void {
  try {
    getStore().setItem(STRIP_HIDE_KEY, String(now + STRIP_HIDE_MS));
  } catch {
    // 저장 불가 — 다음 방문에 다시 보인다
  }
}
