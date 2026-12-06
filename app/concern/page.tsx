"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  EMOTION_OPTIONS,
  EMOTION_GRADIENTS,
  PENDING_KEY,
  YEAR_TAG,
  emotionLabel,
  normalizeEmotionTag,
  yearConcernExamples,
  type EmotionTag,
  type PendingConsultation,
} from "@/lib/emotions";
import { CONTINUATION_KEY, isConcernRewrite } from "@/lib/tarot/session";
import SafetyBanner from "@/components/safety/SafetyBanner";
import { concernSafetyMatch } from "@/lib/sensitive-patterns";
import { trackUiEvent } from "@/lib/analytics/ui-events";
import Icon from "@/components/common/Icon";

const MIN_LEN = 10;
const MAX_LEN = 200;
// 정규화 실패(완전히 낯선 문자열)일 때 흐름을 이어갈 안전 기본값
const DEFAULT_TAG: EmotionTag = "그냥 별콩이한테 털어놓고 싶어";

export default function ConcernPage() {
  const router = useRouter();
  const [emotion, setEmotion] = useState<EmotionTag | null>(null);
  const [concern, setConcern] = useState("");
  const [error, setError] = useState<string | null>(null);
  // 위기 배너 노출 계측 — 같은 분류·강도는 한 번만
  const bannerSeen = useRef<Set<string>>(new Set());
  useEffect(() => {
    const m = concernSafetyMatch(concern);
    if (!m) return;
    const key = `${m.category}:${m.severity}`;
    if (bannerSeen.current.has(key)) return;
    bannerSeen.current.add(key);
    trackUiEvent("concern_safety_banner_shown", { meta: { severity: m.severity, category: m.category } });
  }, [concern]);

  useEffect(() => {
    const stored =
      typeof window !== "undefined"
        ? sessionStorage.getItem("byeolkong:emotion")
        : null;
    if (!stored) {
      router.replace("/");
      return;
    }
    // 구 태그(v2)·낯선 문자열도 정규화해서 흐름을 계속 이어간다
    setEmotion(normalizeEmotionTag(stored) ?? DEFAULT_TAG);

    // /tarot에서 뒤로 돌아온 경우: 기 입력한 고민 복원
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as PendingConsultation;
        if (parsed.concern) setConcern(parsed.concern.slice(0, MAX_LEN));
      } catch {
        /* ignore */
      }
    }
  }, [router]);

  if (!emotion) {
    return (
      <main className="flex flex-1 items-center justify-center px-5">
        <p className="text-text-light text-14">잠시만…</p>
      </main>
    );
  }

  const option = EMOTION_OPTIONS.find((o) => o.tag === emotion);
  const remain = MAX_LEN - concern.length;

  const canProceed = concern.length >= MIN_LEN && concern.length <= MAX_LEN;

  // 위기 신호(정규식 확신 high) — 고민을 쓰는 그 자리에서 상담 전화를. 진행은 막지 않는다.
  // 모두에게(회원·옛 흐름 포함 — 사용자 결정 2026-10-11): high 정규식을 권장안으로 고쳐 연애 어휘 오탐('약속…먹고'·'재회에 목매' 등)을 걷어낸 뒤 넓혔다(lib/sensitive-patterns)
  const safety = concernSafetyMatch(concern);

  const handleNext = () => {
    if (concern.length < MIN_LEN) {
      setError(`고민을 ${MIN_LEN}자 이상 적어줘`);
      return;
    }
    if (concern.length > MAX_LEN) {
      setError(`${MAX_LEN}자까지만 적을 수 있어`);
      return;
    }

    const payload: PendingConsultation = { emotion, concern, type: "tarot" };
    // 새로 적은 고민 = 새 주제 — 앞서 버려진 이어가기 표시(예: "이어서 깊게"를 누르고 결제 없이 떠남)가
    // 이 고민의 리딩에 붙어 옛 리딩 요약이 주입되지 않게 지운다.
    // 단 이어가기 도중 "고민 다시 적기"(CONCERN_REWRITE_HREF)로 온 건 같은 이어가기의 고민을 다듬는 것이라 남긴다(지금 prod 그대로).
    if (!isConcernRewrite(window.location.search)) sessionStorage.removeItem(CONTINUATION_KEY);
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(payload));
    router.push("/tarot");
  };

  return (
    <>
      {/* 진행 단계(고민·운세 선택·카드 뽑기)는 뺐다 — 2단계였던 /select 가 07-17 에 없어진 뒤로 1·3단계에만 남아 끊겨 보였다.
          화면 위치는 앱 헤더 제목이 알려 준다(디자인 다듬기 ② 운영자 K안 11-13) */}
      <main className="flex flex-1 flex-col items-center pt-5 pb-8 w-full animate-fade-in">

        {/* 제목 — 고민 적기·리딩 방법 고르기·카드 뽑기 세 화면이 같은 자리·크기(20/13)로 시작한다(디자인 다듬기 ② 운영자 X안 11-13) */}
        <div className="w-full max-w-md mx-auto px-5 mb-5 flex flex-col items-center">
          <h1 className="font-display text-20 text-eye-purple text-center">
            어떤 고민이야?
          </h1>
          <p className="text-13 text-text-light text-center mt-1">
            편하게 말해줘. 별콩이가 들어볼게
          </p>
        </div>

        {/* 고른 고민 — 보여 주기만(바꾸려면 뒤로 → 홈에서 다시 고른다. '바꾸기'·고르기 창은 운영자 결정으로 뺌 11-12) */}
        {option && (
          <div className="w-full max-w-md mx-auto px-5 mb-5">
            {/* 홈에서 누른 고민 카드가 따라온 모양 — 흰 카드 한 줄(디자인 다듬기 ② /concern 운영자 A안 11-12) */}
            <div className="card w-full flex items-center gap-3 p-3">
              <span
                className="w-12 h-12 rounded-xl flex items-center justify-center overflow-hidden flex-shrink-0"
                style={{ background: EMOTION_GRADIENTS[emotion] }}
                aria-hidden
              >
                <Image
                  src={option.icon}
                  alt=""
                  width={36}
                  height={36}
                  className="object-contain"
                />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-bold text-eye-purple text-15 leading-snug">
                  {emotionLabel(option.tag, new Date())}
                </span>
                <span className="block text-12 text-text-light mt-0.5 leading-snug">
                  {option.description}
                </span>
              </span>
            </div>
          </div>
        )}

        {/* 고민 입력 — 별콩이 채팅창 */}
        <div className="w-full max-w-md mx-auto px-5 mb-6">
          <div
            className="relative rounded-2xl border border-lilac-deep/30 overflow-hidden"
            style={{
              background:
                "linear-gradient(180deg, #16122E 0%, #241C49 45%, #382C6B 100%)", // design-allow: 고민 화면 밤하늘 채팅창(스펙 §2.8 장면)
              boxShadow:
                "0 4px 20px rgba(30,22,53,0.15), inset 0 1px 0 rgba(255,255,255,0.05)",
            }}
          >
            {/* 위 바 — 카톡 대화방 이름처럼 얇게(작은 얼굴 + 이름). 디자인 다듬기 ② /concern 운영자 K1안 11-12 */}
            <div
              className="relative z-10 flex items-center gap-2 px-4 py-2.5"
              style={{ background: "#4A3877" }}
            >
              <span className="relative w-7 h-7 flex-shrink-0">
                <Image
                  src="/profile.png"
                  alt=""
                  fill
                  sizes="28px"
                  className="rounded-full object-cover"
                />
              </span>
              <p className="text-15 font-bold text-white">별콩이</p>
            </div>

            {/* 별 파티클 */}
            <div className="absolute inset-0 pointer-events-none" aria-hidden>
              <div className="absolute top-[26%] left-[12%] w-1 h-1 bg-gold/60 rounded-full" />
              <div
                className="absolute top-[34%] right-[16%] w-1.5 h-1.5 bg-gold-soft/50 rounded-full"
                style={{ animationDelay: "0.5s" }}
              />
              <div
                className="absolute top-[50%] left-[20%] w-1 h-1 bg-white/40 rounded-full"
                style={{ animationDelay: "0.3s" }}
              />
              <div
                className="absolute top-[44%] right-[10%] w-1 h-1 bg-gold/40 rounded-full"
                style={{ animationDelay: "0.9s" }}
              />
              <div
                className="absolute top-[64%] right-[26%] w-1 h-1 bg-lilac/50 rounded-full"
                style={{ animationDelay: "0.2s" }}
              />
              <div
                className="absolute top-[70%] left-[16%] w-1 h-1 bg-gold-soft/40 rounded-full"
                style={{ animationDelay: "1.2s" }}
              />
            </div>

            <div className="relative pt-9 flex flex-col">
              {/* 별콩이 말 — 카톡처럼 왼쪽 프사 + 이름 + 흰 말풍선(실제 대화 화면의 별콩이 말과 같은 쪽) */}
              <div className="flex items-start gap-2 self-start max-w-[86%] px-3.5">
                <span className="relative w-10 h-10 flex-shrink-0 rounded-2xl overflow-hidden bg-white">
                  <Image src="/profile.png" alt="별콩이" fill sizes="40px" className="object-cover" />
                </span>
                <div className="min-w-0">
                  <p className="text-12 text-accent-on-dark mb-1 ml-0.5">별콩이</p>
                  <div className="bg-white rounded-2xl rounded-tl-sm px-3.5 py-2.5">
                    <p className="text-14 font-bold text-eye-purple leading-tight">
                      무슨 일이 있었어?
                    </p>
                    <p className="text-12 text-text-light mt-1 leading-relaxed">
                      천천히, 생각나는 대로 적어줘
                    </p>
                  </div>
                </div>
              </div>

              {/* 연도 고민만 — 별콩이가 내미는 예시 목록(운영자 12-06 A안). 누르면 입력칸이 채워지고, 고쳐 써도 된다.
                  오른쪽 흰 말풍선은 '내가 보낸 말'처럼 보여 선택지로 안 읽혀서 별콩이 쪽에 목록 카드로 붙였다 */}
              {emotion === YEAR_TAG && (
                <div className="mt-2 pl-[62px] pr-3.5">
                  <div className="bg-white rounded-2xl overflow-hidden">
                    <p className="px-3.5 pt-2.5 pb-1.5 text-12 font-bold text-accent">이 중에서 골라도 돼</p>
                    {yearConcernExamples(new Date()).map((ex, index) => (
                      <button
                        key={ex}
                        type="button"
                        onClick={() => {
                          setConcern(ex);
                          if (error) setError(null);
                          trackUiEvent("concern_example_clicked", { meta: { tag: "new_year", index } });
                        }}
                        className="w-full flex items-center gap-2 px-3.5 py-2.5 border-t border-lilac-mid/40 text-left"
                      >
                        <span className="flex-1 text-13 font-bold text-eye-purple">{ex}</span>
                        <Icon name="chev_r" size={14} className="text-accent shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 사용자 입력 */}
              {/* 입력칸 — 카톡 메시지 입력창처럼 판 아래에 끝까지 붙는다. 밤 판을 넉넉히(mt-21) 두고 입력칸은 160px(운영자 X안 11-13) */}
              <div className={`flex w-full ${emotion === YEAR_TAG ? "mt-5" : "mt-21"}`}>
                <div className="relative flex-1 bg-white focus-within:ring-2 focus-within:ring-inset focus-within:ring-lilac-deep/50 transition-all">
                  <textarea
                    value={concern}
                    onChange={(e) => {
                      setConcern(e.target.value.slice(0, MAX_LEN));
                      if (error) setError(null);
                    }}
                    placeholder="요즘 마음에 남는 일을 솔직하게 적어줘.&#10;상황, 사람, 내 마음... 뭐든 좋아"
                    className="w-full h-40 px-4 pt-3.5 pb-1.5 bg-transparent text-14 text-eye-purple leading-relaxed resize-none focus:outline-none placeholder:text-text-faint"
                  />
                  <div className="flex justify-between items-center px-4 pb-2.5 text-11">
                    <span className="text-text-light">
                      구체적일수록 더 깊은 대화가 가능해
                    </span>
                    <span
                      className={`font-semibold tabular-nums ${
                        remain < 0
                          ? "text-red-500"
                          : concern.length >= MAX_LEN * 0.85
                          ? "text-gold"
                          : "text-text-light"
                      }`}
                    >
                      {concern.length} / {MAX_LEN}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {safety && (
          <div className="w-full max-w-md mx-auto px-5 -mt-3 mb-3">
            <SafetyBanner category={safety.category} severity={safety.severity} />
          </div>
        )}

        {error && (
          <p className="text-12 text-red-500 text-center px-5 max-w-md mb-3">
            {error}
          </p>
        )}

        <div className="w-full max-w-md mx-auto px-5 flex flex-col gap-2.5">
          <button
            onClick={handleNext}
            disabled={!canProceed}
            className="btn btn-primary btn-lg disabled:cursor-not-allowed"
          >
            {concern.length < MIN_LEN
              ? `${MIN_LEN}자 이상 적어줘`
              : "타로 카드 뽑으러 가기"}
          </button>
          {/* 앱에선 위 헤더 ‹ 와 겹쳐 숨긴다(web-only) — 디자인 다듬기 ② /concern 운영자 A안 11-12 */}
          <Link
            href="/"
            className="web-only btn btn-text btn-lg"
          >
            뒤로
          </Link>
        </div>
      </main>
    </>
  );
}
