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
import ConcernChatPanel from "@/components/consult/ConcernChatPanel";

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
        <ConcernChatPanel
          value={concern}
          onChange={(v) => {
            setConcern(v);
            if (error) setError(null);
          }}
          maxLen={MAX_LEN}
          examples={
            emotion === YEAR_TAG ? (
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
            ) : undefined
          }
        />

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
