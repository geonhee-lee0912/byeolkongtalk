"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { appHaptic } from "@/lib/app-context";
import { trackUiEvent } from "@/lib/analytics/ui-events";

type TabKey = "consult" | "fortune" | "byeolmaru" | "shop" | "me";

interface TabDef {
  key: TabKey;
  label: string;
  href: string;
  /** 활성 판단용 prefix 목록 — 첫 매치되는 prefix 가 있으면 active */
  matchPrefixes: string[];
  /** 솔리드(면으로 채운) 커스텀 글리프 — byeolkong 톤. 상태는 라인/필 2-state 가 아니라 색으로 구분. */
  icon: string;
  /** 별 구멍(knockout)이 있는 글리프는 evenodd 로 렌더 → 뒤 배경(pill·크림)이 비친다. */
  iconEvenOdd?: boolean;
}

const ICON_CLASS = "w-[22px] h-[22px]";

const TABS: TabDef[] = [
  {
    key: "consult",
    label: "타로 상담",
    href: "/",
    matchPrefixes: ["/", "/saju", "/concern", "/tarot"],
    // 말풍선 + 별(구멍) — 타로 + 톡
    icon: "M5 4.3h13.2a2.3 2.3 0 0 1 2.3 2.3v8.5a2.3 2.3 0 0 1-2.3 2.3h-6.4L7.4 21v-3.6H5a2.3 2.3 0 0 1-2.3-2.3V6.6A2.3 2.3 0 0 1 5 4.3Zm6.7 3.4-1 2.3-2.3 1 2.3 1 1 2.3 1-2.3 2.3-1-2.3-1Z",
    iconEvenOdd: true,
  },
  {
    key: "fortune",
    label: "사주 운세",
    href: "/fortune",
    matchPrefixes: ["/fortune"],
    // 초승달 + 별
    icon: "M13.6 3A9 9 0 1 0 21 15.8 7.2 7.2 0 0 1 13.6 3Zm4.3 .4 1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1Z",
  },
  {
    key: "byeolmaru",
    label: "별마루",
    href: "/byeolmaru",
    // /relationship(우리 사이) 진입점이 홈 고정 카드로 이동(2026-09-06) → 더는 별마루 탭으로 하이라이트하지 않는다
    // (홈에서 진입하는데 3탭이 켜지면 어색. /relationship 은 이제 어떤 탭도 활성 아님)
    matchPrefixes: ["/byeolmaru"],
    // 달력 + 별(구멍) — 상단 고리 2개 + 본체, 가운데 4꼭지 별을 knockout
    icon: "M7.6 2.4h1.6v2h5.6v-2h1.6v2h1.8A2.3 2.3 0 0 1 20.5 6.7v12A2.3 2.3 0 0 1 18.2 21H5.8A2.3 2.3 0 0 1 3.5 18.7v-12A2.3 2.3 0 0 1 5.8 4.4h1.8v-2Zm4.4 8.6-1.05 2.4-2.4 1.05 2.4 1.05 1.05 2.4 1.05-2.4 2.4-1.05-2.4-1.05Z",
    iconEvenOdd: true,
  },
  {
    key: "shop",
    label: "별콩 상점",
    href: "/shop",
    matchPrefixes: ["/shop"],
    // 별 코인 (원 + 별 구멍, 중앙 정렬)
    icon: "M12 3.4a8.6 8.6 0 1 1 0 17.2 8.6 8.6 0 0 1 0-17.2Zm0 4.6-1.2 2.8-2.8 1.2 2.8 1.2 1.2 2.8 1.2-2.8 2.8-1.2-2.8-1.2Z",
    iconEvenOdd: true,
  },
  {
    key: "me",
    label: "마이",
    href: "/mypage",
    matchPrefixes: ["/mypage", "/readings"],
    // 사람 실루엣
    icon: "M12 4.2a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2Zm0 8.4c4 0 7 1.95 7 4.35V20H5v-3.05c0-2.4 3-4.35 7-4.35Z",
  },
];

function isActive(pathname: string, tab: TabDef): boolean {
  // 정확 매치 또는 prefix 매치. "/" 는 정확 매치만 (모든 페이지가 / 로 시작하니까)
  return tab.matchPrefixes.some((p) =>
    p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(`${p}/`)
  );
}

export default function BottomTab() {
  const pathname = usePathname() || "/";
  // 보관함(/readings)에서 다시보기로 진입하면 (?from=history) 목적지 탭이 아니라
  // 항상 "내 정보" 탭이 filled 되도록 강제한다 (보관함이 내 정보로 이동).
  const fromHistory = useSearchParams().get("from") === "history";
  const [meUnread, setMeUnread] = useState(0);
  // 별마루 "오늘 거리" 점 — 오늘 아직 안 본 게 있으면 켠다.
  // 🔴 조회는 읽기 전용 `/api/byeolmaru/today-seen` 으로만. `/api/byeolmaru/calendar` 는
  //    **호출만으로 출석이 찍히므로**(방문=출석) 전 지면에 깔리는 여기서 부르면 점이
  //    영원히 안 뜨고 스트릭까지 오염된다.
  const [byeolmaruUnseen, setByeolmaruUnseen] = useState(false);
  // 전 지면에 깔리는 컴포넌트라 네비게이션마다 때리지 않는다 — 마운트당 1회.
  const seenChecked = useRef(false);
  useEffect(() => {
    // 별마루에 들어왔으면 그 방문이 곧 출석이다 → 서버 왕복을 기다리지 않고 바로 끈다.
    if (pathname.startsWith("/byeolmaru")) {
      setByeolmaruUnseen(false);
      seenChecked.current = true;
      return;
    }
    if (seenChecked.current) return;
    seenChecked.current = true;
    void fetch("/api/byeolmaru/today-seen", { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : null))
      .then((d) => {
        if (d) setByeolmaruUnseen(d.seenToday === false);
      })
      .catch(() => {});
  }, [pathname]);
  useEffect(() => {
    void fetch("/api/inquiries/unread-count", { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : null))
      .then((d) => {
        if (d) setMeUnread(d.count ?? 0);
      })
      .catch(() => {});
  }, [pathname]);

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 bg-cream/95 backdrop-blur-md border-t border-lilac-soft/70"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="주요 메뉴"
    >
      <div className="max-w-md mx-auto h-16 flex items-stretch px-1">
        {TABS.map((tab) => {
          const active = fromHistory
            ? tab.key === "me"
            : isActive(pathname, tab);
          return (
            <Fragment key={tab.key}>
              <Link
                href={tab.href}
                className={[
                  "flex-1 flex flex-col items-center justify-center px-1.5 transition-colors",
                  active
                    ? "text-eye-purple"
                    : "text-text-light hover:text-eye-purple",
                ].join(" ")}
                aria-current={active ? "page" : undefined}
                data-nav="tab"
                onClick={(e) => {
                  // 탭으로 갔는지 화면 안 링크로 갔는지 가르려고 남긴다(같은 탭 다시 누름도 — from_path === href)
                  trackUiEvent("tab_clicked", { meta: { tab: tab.key, from_path: pathname } });
                  // 지금 탭을 다시 누르면 맨 위로(앱 관례 — 스펙 2026-11-07-앱-화면 §5 ⑤). 웹도 같은 동작
                  if (active && pathname === tab.href) {
                    e.preventDefault();
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }
                  // 다른 탭으로 옮길 때만 가볍게 진동(앱 caps ui) — 스펙 §5 ⑥
                  if (!active) appHaptic("light");
                }}
              >
                {/* 선택 탭: 아이콘 뒤에만 작은 라일락 알약, 나머지 탭 아이콘은 연하게(디자인 다듬기 ② 공통 틀 운영자 C안 11-12).
                    알약 칸은 항상 그려 두고 바탕색만 바꿔 레이아웃을 고정한다. */}
                <span className="w-full flex flex-col items-center justify-center gap-1 py-1.5">
                  <span
                    className={[
                      "flex items-center justify-center w-13 h-7 rounded-full transition-colors",
                      // design-allow: 이 칸엔 아이콘(svg)만 있다 — lilac-deep 은 글자 아닌 곳에 쓰는 색(라벨 글자는 아래 text-light)
                      active ? "bg-lilac-soft" : "text-lilac-deep",
                    ].join(" ")}
                  >
                  <span className="relative">
                    <svg
                      className={ICON_CLASS}
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden
                    >
                      <path
                        d={tab.icon}
                        fillRule={tab.iconEvenOdd ? "evenodd" : undefined}
                      />
                    </svg>
                    {/* 별마루 점은 ping 을 쓰지 않는다 — "새 답변"(아래)과 급함이 다르고,
                        매일 뜨는 신호라 깜빡이면 금방 피로해진다.
                        색은 금색이 아니라 로즈 + 크림 테두리 — 금색은 크림 배경 대비 1.6:1 이라
                        안 보였고, 테두리 없이 아이콘 모서리에 붙으면 아이콘 장식처럼 읽혔다. */}
                    {tab.key === "byeolmaru" && byeolmaruUnseen && (
                      <span
                        className="absolute -top-px -right-px inline-flex h-2 w-2 rounded-full bg-rose-500 ring-2 ring-cream"
                        aria-label="오늘 아직 안 본 게 있어"
                      />
                    )}
                    {tab.key === "me" && meUnread > 0 && (
                      <span
                        className="absolute -top-0.5 -right-0.5 flex h-2 w-2"
                        aria-label="새 답변"
                      >
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lilac-deep opacity-75" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-lilac-deep" />
                      </span>
                    )}
                  </span>
                  </span>
                  <span
                    className={[
                      "text-11 leading-none tracking-tight",
                      active ? "font-bold" : "font-medium",
                    ].join(" ")}
                  >
                    {tab.label}
                  </span>
                </span>
              </Link>
            </Fragment>
          );
        })}
      </div>
    </nav>
  );
}
