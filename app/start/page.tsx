"use client";

// 광고 전용 랜딩 — variant(counsel|daily|tarot|reunion|contact)별 메뉴만 노출.
// variant 파라미터 규약: 전용 `v` 우선, utm_content 는 레거시 폴백 (기존 라이브 광고
// URL 호환). 신규 광고는 /start?v=<variant>&utm_content={{ad.name}}&utm_term={{placement}}
// 형태 — utm_content 는 어트리뷰션(개별 소재명) 전용으로 분리.
// 유효 variant 없이 직접 진입하면 홈으로 (오가닉 유저는 이 페이지를 모르게).
// 선택 → (비로그인) 카카오 로그인 → 웰컴 팝업 → 기존 흐름 핸드오프.

import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import { WELCOME_BONUS_STARS } from "@/lib/constants";
import {
  EMOTION_OPTIONS,
  CONCERN_LIST_OPTIONS,
  EMOTION_GRADIENTS,
  LOVE_TAGS,
  type EmotionTag,
  type EmotionOption,
} from "@/lib/emotions";
import {
  fortuneListAt,
  FORTUNE_GRADIENTS,
  type FortuneConfig,
} from "@/lib/fortune/types";
import WelcomeStarsModal from "@/components/start/WelcomeStarsModal";
import AppleLoginButton from "@/components/auth/AppleLoginButton";
import { safeInternalPath } from "@/lib/safe-internal-path";
import { getConsentStatus, subscribeConsentStatus, type ConsentStatus } from "@/lib/consent/client";
import { FortuneIcon } from "@/components/fortune/FortuneIcon";
import Icon from "@/components/common/Icon";

const VARIANTS = ["counsel", "daily", "tarot", "reunion", "contact", "love"] as const;
type Variant = (typeof VARIANTS)[number];

const HERO_COPY: Record<Variant, { line1: string; line2: string }> = {
  counsel: { line1: "요즘 마음 복잡하지?", line2: "별콩이가 들어줄게" },
  daily: { line1: "오늘 하루,", line2: "어떤 흐름일까?" },
  tarot: { line1: "카드는 네가", line2: "직접 뽑아" },
  reunion: { line1: "헤어진 그 사람,", line2: "아직 나를 생각할까?" },
  contact: { line1: "핸드폰만 보고 있는", line2: "너에게" },
  love: { line1: "그 사람은 지금", line2: "무슨 생각을 할까" },
};

// 종료한 상품의 옛 광고 URL → 기본 화면(counsel). 우리 사이(연애 상담)·연애 시뮬은 2026-11-21 서비스 종료.
// 옛 광고가 v=relationship 으로 들어와도 홈으로 튕기지 않고 광고 랜딩(가입 유도·고민 목록)을 그대로 쓴다.
const RETIRED_VARIANTS: Record<string, Variant> = { relationship: "counsel" };

/** 연애 직행 variant → 하이라이트 태그 */
const LOVE_VARIANT_TAG: Partial<Record<Variant, EmotionTag>> = {
  reunion: "재회할 수 있을까",
  contact: "언제 연락 올까, 타이밍이 궁금해",
  love: "걔 속마음이 궁금해", // 범용연애 캐치올 (의도적 모호 태그)
};

// daily variant 광고 랜딩: 오늘의 운세는 은퇴(별마루 이사) → 진열대(유료)만 노출.
// (이 variant 로 오는 광고가 있으면 목적지 재검토 필요 — 무료 오늘 사주는 이제 /byeolmaru.)
// 날짜에 따라 연도별 판이 바뀐다(lib/fortune/yearly.ts) — 모듈 상수로 굳히지 않는다.
const dailyOrdered = (): FortuneConfig[] => fortuneListAt();

// 연애 존 태그만 (EMOTION_OPTIONS 순서 유지)
const LOVE_OPTIONS: EmotionOption[] = EMOTION_OPTIONS.filter((o) =>
  LOVE_TAGS.includes(o.tag)
);

function isVariant(v: string | null): v is Variant {
  return VARIANTS.includes(v as Variant);
}

const START_PENDING_KEY = "byeolkong:start_pending";

type StartPending =
  | { kind: "emotion"; tag: EmotionTag }
  | { kind: "fortune"; href: string };

function readPending(): StartPending | null {
  try {
    const raw = sessionStorage.getItem(START_PENDING_KEY);
    return raw ? (JSON.parse(raw) as StartPending) : null;
  } catch {
    return null;
  }
}

export default function StartPage() {
  return (
    <Suspense fallback={null}>
      <StartPageInner />
    </Suspense>
  );
}

function StartPageInner() {
  const router = useRouter();
  const sp = useSearchParams();
  // 전용 v 파라미터 우선, utm_content 는 레거시 폴백 (기존 라이브 광고 URL 호환)
  const rawVariant = sp.get("v") ?? sp.get("utm_content");
  const variant = (rawVariant && RETIRED_VARIANTS[rawVariant]) ?? rawVariant;
  const valid = isVariant(variant);

  // 광고 전용 가드 — 유효 variant 없으면 홈으로
  useEffect(() => {
    if (!valid) router.replace("/");
  }, [valid, router]);

  // 핸드오프: 저장된 선택을 기존 흐름으로. router.push(소프트) 라 브라우저 백 = /start
  // 복귀. 하드 내비게이션 금지 — 로그인 콜백 직후엔 AuthBootstrap 의 세션 sync fetch 가
  // 진행 중이라 풀 페이지 이동이 sync 를 죽여 앱 전체가 비로그인으로 고착된다.
  // (AuthBootstrap 의 URL 정리 replace 는 /start 예외로 스킵되므로 push 레이스 없음)
  const proceed = (pending: StartPending) => {
    try {
      sessionStorage.removeItem(START_PENDING_KEY);
    } catch {}
    if (pending.kind === "emotion") {
      try {
        sessionStorage.setItem("byeolkong:emotion", pending.tag);
      } catch {}
      router.push("/concern");
    } else {
      // sessionStorage 위조/파손 방어 — 내부 path 만 push
      const safeHref = safeInternalPath(pending.href);
      if (safeHref) router.push(safeHref);
    }
  };

  const handleSelect = (pending: StartPending) => {
    try {
      sessionStorage.setItem(START_PENDING_KEY, JSON.stringify(pending));
    } catch {}
    // 로그인 판정은 loggedIn state 재사용 (login=success + AuthBootstrap sync 반영).
    // 미판정(null)이면 보수적으로 로그인 페이지로 — 세션 있으면 즉시 복귀한다.
    if (loggedIn !== true) {
      router.push(
        `/login?next=${encodeURIComponent(`/start?${sp.toString()}`)}`
      );
      return;
    }
    proceed(pending);
  };

  const [welcomeOpen, setWelcomeOpen] = useState(false);
  // 동의 화면(AuthBootstrap 이 덮는다)이 떠 있으면 웰컴 팝업은 동의를 마친 뒤에 — 판정 전(unknown)에도 기다린다
  const consentStatus = useSyncExternalStore<ConsentStatus>(subscribeConsentStatus, getConsentStatus, () => "unknown");
  // 가입 유도 박스 노출 판정 — 로그인 유저에겐 "지금 가입하면" 이 어긋나니 숨김.
  // localStorage 는 AuthBootstrap 이 비동기로 sync 하므로 마운트 시점 값만 믿으면
  // 로그인 직후 복귀에서 오판한다 — login=success 는 즉시 로그인 취급 + sync 이벤트 구독.
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);

  useEffect(() => {
    const check = () => {
      try {
        const raw = localStorage.getItem("byeolkong_user");
        setLoggedIn(!!(raw && JSON.parse(raw)));
      } catch {
        setLoggedIn(false);
      }
    };
    if (sp.get("login") === "success") {
      setLoggedIn(true); // 카카오 콜백 복귀 — 세션 쿠키가 방금 생김
    } else {
      check();
    }
    // AuthBootstrap 이 서버 세션 ↔ localStorage sync 를 마치면 재판정
    window.addEventListener("byeolkong:user-updated", check);
    return () => window.removeEventListener("byeolkong:user-updated", check);
    // 마운트 1회 + 이벤트 구독 (sp 는 초기값만 필요)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 로그인 복귀: 신규가입(welcome=1)이면 팝업, 기존 유저면 pending 바로 진행
  useEffect(() => {
    if (!valid) return;
    if (sp.get("login") !== "success") return;
    if (sp.get("welcome") === "1") {
      setWelcomeOpen(true);
      return;
    }
    const pending = readPending();
    if (pending) {
      proceed(pending);
      return;
    }
    // 진행할 선택이 없으면(가입 박스 직행 등) 본체 홈으로 보낸다 — 광고 랜딩에 고이지 않게.
    router.push("/");
    // 마운트 1회 판정 (로그인 복귀는 항상 fresh mount)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valid]);

  const handleWelcomeClose = () => {
    setWelcomeOpen(false);
    // 새로고침/뒤로가기 시 팝업 재노출 방지 — login/welcome 파라미터만 제거 (utm 유지).
    // router.replace 는 바로 뒤 proceed 의 push 에 밀려 히스토리에 안 남으므로,
    // 네이티브 replaceState 로 현재 엔트리를 동기 정리한다.
    const clean = new URLSearchParams(sp.toString());
    clean.delete("login");
    clean.delete("welcome");
    window.history.replaceState(null, "", `/start?${clean.toString()}`);
    const pending = readPending();
    if (pending) proceed(pending);
    else router.push("/"); // 선택 없이 가입 → 본체 홈으로
  };

  if (!valid) return null;
  const heroCopy = HERO_COPY[variant];

  return (
    <main className="min-h-dvh w-full flex flex-col items-center animate-fade-in">
      <div className="w-full max-w-md mx-auto flex flex-col">
        {/* 다크 히어로 — 광고 카피 매칭 (홈처럼 max-w-md 안 + 둥근 하단) */}
        <section
          className="relative w-full overflow-hidden rounded-b-3xl"
          style={{
            background:
              "linear-gradient(180deg, #16122E 0%, #241C49 45%, #4A3A82 100%)", // design-allow: 광고 랜딩 밤하늘 첫 화면(스펙 §2.8 장면)
          }}
        >
          {/* 별 파티클 */}
          <div className="absolute inset-0 pointer-events-none" aria-hidden>
            <div className="absolute top-[10%] left-[16%] w-2 h-2 bg-gold rounded-full" />
            <div
              className="absolute top-[18%] right-[14%] w-1.5 h-1.5 bg-gold-soft rounded-full"
              style={{ animationDelay: "0.4s" }}
            />
            <div
              className="absolute top-[34%] left-[9%] w-1 h-1 bg-white rounded-full"
              style={{ animationDelay: "0.8s" }}
            />
            <div
              className="absolute top-[26%] right-[26%] w-1 h-1 bg-gold-soft rounded-full"
              style={{ animationDelay: "1.2s" }}
            />
            <div
              className="absolute top-[56%] right-[12%] w-1.5 h-1.5 bg-gold rounded-full"
              style={{ animationDelay: "0.6s" }}
            />
            <div
              className="absolute top-[14%] left-[42%] w-1 h-1 bg-white rounded-full"
              style={{ animationDelay: "1.6s" }}
            />
            <div
              className="absolute top-[48%] left-[20%] w-1 h-1 bg-gold-soft rounded-full"
              style={{ animationDelay: "1.0s" }}
            />
            <div
              className="absolute top-[64%] left-[38%] w-1 h-1 bg-white rounded-full"
              style={{ animationDelay: "0.2s" }}
            />
          </div>

          <div className="relative z-10 px-5 pt-12 pb-8 flex flex-col items-center">
            <div className="relative w-[120px] h-[120px] mb-3">
              <Image
                src="/byeolkong-hero.png"
                alt="별콩이"
                fill
                sizes="120px"
                priority
                className="object-contain drop-shadow-lg"
              />
            </div>
            <h1
              className="font-display text-28 text-white leading-snug text-center"
              style={{ textShadow: "0 2px 16px rgba(120,90,200,0.55)" }}
            >
              {heroCopy.line1}
              <br />
              {heroCopy.line2}
            </h1>
          </div>
        </section>

        {/* 가입 유도 박스 — 웰컴 별 안내 + 카카오 가입 (비로그인만) */}
        {loggedIn === false && (
          <div className="card mx-5 mt-4 flex flex-col items-center gap-3">
            <p className="text-14 font-extrabold text-eye-purple">
              지금 가입하면 웰컴 별 {WELCOME_BONUS_STARS}개
            </p>
            <a
              href={`/api/auth/login/kakao?next=${encodeURIComponent(
                `/start?${sp.toString()}`
              )}`}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#FEE500] text-[#3C1E1E] font-bold text-14 hover:brightness-95 active:scale-[0.98] transition"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden
              >
                <path d="M12 3C6.5 3 2 6.6 2 11c0 2.8 1.8 5.3 4.6 6.8L5.4 22l4.6-2.5c.7.1 1.4.1 2 .1 5.5 0 10-3.6 10-8S17.5 3 12 3z" />
              </svg>
              카카오로 3초만에 가입하고 별 받기
            </a>
            <AppleLoginButton next={`/start?${sp.toString()}`} surface="start_page" compact />
          </div>
        )}

        {/* 서비스 메뉴 — variant 분기 */}
        <section className="w-full px-5 py-6 flex flex-col gap-3">
        {variant === "counsel" && (
          <>
            <p className="text-13 font-bold text-eye-purple px-1">
              어떤 고민이야? 골라봐
            </p>
            <EmotionList
              onSelect={(tag) => handleSelect({ kind: "emotion", tag })}
            />
          </>
        )}

        {LOVE_VARIANT_TAG[variant] && (
          <LoveDirectMenu
            tag={LOVE_VARIANT_TAG[variant]!}
            onSelect={(tag) => handleSelect({ kind: "emotion", tag })}
          />
        )}

        {variant === "daily" && (
          <>
            <p className="text-13 font-bold text-eye-purple px-1">
              보고 싶은 운세 리포트를 골라봐
            </p>
            <FortuneMenuList
              items={dailyOrdered()}
              onSelect={(href) => handleSelect({ kind: "fortune", href })}
            />
          </>
        )}

        {variant === "tarot" && (
          <>
            <p className="text-13 font-bold text-eye-purple px-1">
              어떤 고민이야? 골라봐
            </p>
            <EmotionList
              onSelect={(tag) => handleSelect({ kind: "emotion", tag })}
            />
          </>
        )}
        </section>

        {/* 본체 진입점 — 메뉴를 다 본 뒤의 탈출구 (소프트 내비: 하단탭·헤더 있는 본체로) */}
        <div className="mx-5 mb-10">
          <button
            onClick={() => router.push("/")}
            className="btn btn-text btn-lg"
          >
            별콩톡 전체 보러가기
          </button>
        </div>
      </div>
      {welcomeOpen && consentStatus === "clear" && <WelcomeStarsModal onStart={handleWelcomeClose} />}
    </main>
  );
}

/** reunion/contact 등 연애 직행 variant — 하이라이트 태그 + 나머지 연애 존 목록 */
function LoveDirectMenu({
  tag,
  onSelect,
}: {
  tag: EmotionTag;
  onSelect: (tag: EmotionTag) => void;
}) {
  const option = EMOTION_OPTIONS.find((o) => o.tag === tag);
  const otherOptions = LOVE_OPTIONS.filter((o) => o.tag !== tag);
  if (!option) return null;

  return (
    <>
      <div className="card-report flex flex-col items-center gap-3 text-center">
        <span
          className="text-12 font-bold px-3 py-1 rounded-full bg-[#E48BA0]/10"
          style={{ color: "#E48BA0" }}
        >
          네가 보고 온 그 고민
        </span>
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center overflow-hidden"
          style={{ background: EMOTION_GRADIENTS[tag] }}
        >
          <Image
            src={option.icon}
            alt=""
            width={48}
            height={48}
            className="object-contain"
          />
        </div>
        <p className="font-display text-20 text-eye-purple leading-snug">
          {tag}
        </p>
        <p className="text-13 text-text-light leading-relaxed -mt-1.5">
          {option.description}
        </p>
        <button
          onClick={() => onSelect(tag)}
          className="btn btn-primary btn-lg mt-1"
        >
          별콩이한테 물어보기
        </button>
      </div>

      <p className="text-13 font-bold text-eye-purple px-1 mt-2">
        다른 연애 고민이라면
      </p>
      <EmotionList options={otherOptions} onSelect={onSelect} />
    </>
  );
}

function EmotionList({
  options = CONCERN_LIST_OPTIONS,
  onSelect,
}: {
  options?: EmotionOption[];
  onSelect: (tag: EmotionTag) => void;
}) {
  return (
    <>
      {options.map((option) => (
        <button
          key={option.tag}
          onClick={() => onSelect(option.tag)}
          className="card flex items-center gap-3.5 transition text-left"
        >
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 overflow-hidden"
            style={{ background: EMOTION_GRADIENTS[option.tag] }}
          >
            <Image
              src={option.icon}
              alt=""
              width={42}
              height={42}
              className="object-contain"
            />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-eye-purple text-15 leading-snug">
              {option.tag}
            </p>
            <p className="text-12 text-text-light mt-0.5 leading-relaxed">
              {option.description}
            </p>
          </div>
        </button>
      ))}
    </>
  );
}

function FortuneMenuList({
  items,
  onSelect,
}: {
  items: FortuneConfig[];
  onSelect: (href: string) => void;
}) {
  return (
    <>
      {items.map((f) => {
        return (
          <button
            key={f.emotionTag}
            onClick={() => onSelect(f.href)}
            className="card flex items-center gap-3.5 text-left transition"
          >
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center text-22 shrink-0"
              style={{ background: FORTUNE_GRADIENTS[f.type] }}
            >
              <FortuneIcon type={f.type} year={f.year} size={30} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-15 font-bold text-eye-purple">
                  {f.label}
                </span>
                {f.cost > 0 && (
                  <span className="text-11 font-bold text-accent bg-lilac-soft/60 px-1.5 py-0.5 rounded-full">
                    <Icon name="star" size={14} className="inline align-[-2px] mr-0.5" />{f.cost}
                  </span>
                )}
              </div>
              <p className="text-13 text-text-light mt-1 leading-snug line-clamp-2">
                {f.tagline}
              </p>
            </div>
          </button>
        );
      })}
    </>
  );
}

