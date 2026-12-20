"use client";

// 웹 '앱 받기' — 홈 맨 위 띠(AppInstallStrip)와 결과 화면 카드(AppInstallCard), 초대 가입 끝 화면의 큰 버튼(AppInstallButton).
// 설계 docs/superpowers/specs/2026-12-14-웹-앱받기-배너-design.md · 시안 docs/superpowers/specs/assets/2026-12-14-웹-앱받기/
// 서버는 기기와 숨김 기록을 모르므로 마운트 뒤에 판정해서 그린다(서버 HTML·첫 그림엔 없음).
// 폰 웹에서만: 우리 앱 웹뷰는 web-only 로 숨기고, 판정에서도 빼 둔다(web-only CSS 가 늦어도 그리지 않게).
import { useEffect, useState } from "react";
import { trackUiEvent } from "@/lib/analytics/ui-events";
import { getAppInfo } from "@/lib/app-context";
import Icon from "@/components/common/Icon";
import {
  APP_INSTALL_COPY, hideStrip, isStripHidden, storeTarget, storeUrl,
  type AppInstallSlot, type StoreOs,
} from "@/lib/app-install";
import { hasReferralMarker } from "@/lib/referral/code";

/** 이 브라우저의 스토어 — 폰 웹만. 우리 앱 웹뷰·PC 는 null(그리지 않는다). 마운트 뒤에 정해진다 */
export function useStoreOs(): StoreOs | null {
  const [os, setOs] = useState<StoreOs | null>(null);
  useEffect(() => {
    if (getAppInfo()) return;
    setOs(storeTarget(navigator.userAgent));
  }, []);
  return os;
}

function track(slot: AppInstallSlot, os: StoreOs) {
  trackUiEvent("app_install_clicked", { meta: { slot, os } });
}

function AppIcon() {
  return (
    <span
      aria-hidden
      className="flex-none w-10 h-10 rounded-xl flex items-center justify-center bg-lilac-soft"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- 25px 아이콘 하나, 최적화 불필요 */}
      <img src="/icon.png" alt="" width={25} height={25} />
    </span>
  );
}

/** 홈 헤더 바로 아래, 캐러셀 위. ✕ 또는 '앱 받기'를 누르면 그 브라우저에서 7일 숨김 */
export function AppInstallStrip() {
  const os = useStoreOs();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    // 초대받아 온 브라우저는 띠도 안 그린다(가입을 먼저 마친다)
    setHidden(isStripHidden(() => localStorage, Date.now()) || hasReferralMarker(document.cookie));
  }, []);
  if (!os || hidden) return null;

  const close = () => {
    hideStrip(() => localStorage, Date.now());
    setHidden(true);
  };
  return (
    <div className="web-only w-full bg-white border-b border-lilac-mid/35 flex items-center gap-2 py-2.5 pr-3.5 pl-2 animate-strip-open">
      <button
        type="button"
        aria-label="닫기"
        onClick={close}
        className="flex-none w-7 h-7 flex items-center justify-center text-text-faint"
      >
        <Icon name="close" size={18} />
      </button>
      <AppIcon />
      <div className="flex-1 min-w-0">
        <p className="text-14 font-bold text-eye-purple leading-tight">{APP_INSTALL_COPY.title}</p>
        <p className="text-12 text-text-light mt-0.5 leading-snug">{APP_INSTALL_COPY.sub}</p>
      </div>
      <a
        href={storeUrl(os, "web_home")}
        onClick={() => {
          track("web_home", os);
          // 숨김 기록은 바로, 띠 치우기는 다음 차례 — 누르는 중에 <a> 가 빠지면 사파리·앱 안 브라우저가 이동을 안 할 수 있다
          hideStrip(() => localStorage, Date.now());
          setTimeout(() => setHidden(true), 0);
        }}
        className="btn btn-primary btn-sm flex-none"
      >
        {APP_INSTALL_COPY.cta}
      </a>
    </div>
  );
}

/** 결과 화면 카드 — 닫기 없음. 공유로 남이 연 화면엔 부르는 쪽이 넣지 않는다 */
export function AppInstallCard({ slot }: { slot: "web_tarot_result" | "web_fortune_result" }) {
  const os = useStoreOs();
  // 초대 표시가 있으면 카드도 숨김(첫 그림 깜빡임 방지로 기본 숨김, 마운트 뒤 판정)
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    setHidden(hasReferralMarker(document.cookie));
  }, []);
  if (!os || hidden) return null;
  return (
    <div className="web-only w-full max-w-md mx-auto px-5 mt-4">
      <div className="flex items-center gap-3 rounded-2xl bg-white shadow-card py-3.5 pr-3 pl-3.5">
        <AppIcon />
        <div className="flex-1 min-w-0">
          <p className="text-13 font-bold text-eye-purple leading-tight">{APP_INSTALL_COPY.title}</p>
          <p className="text-12 text-text-light mt-0.5 leading-snug">{APP_INSTALL_COPY.sub}</p>
        </div>
        <a href={storeUrl(os, slot)} onClick={() => track(slot, os)} className="btn btn-primary btn-sm flex-none">
          {APP_INSTALL_COPY.cta}
        </a>
      </div>
    </div>
  );
}

/** 초대 가입 끝 화면 맨 아래 버튼 묶음의 '앱 받기'(운영자 12-19 시안) — 그릴지는 부르는 쪽이 useStoreOs 로 정한다.
 *  그 화면은 가입 콜백이 초대 표시를 지운 뒤라 초대 가드가 필요 없다 */
export function AppInstallButton({ slot, os }: { slot: "web_invite_done"; os: StoreOs }) {
  return (
    <a href={storeUrl(os, slot)} onClick={() => track(slot, os)} className="web-only btn btn-primary btn-lg">
      {APP_INSTALL_COPY.cta}
    </a>
  );
}
