"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import SajuBoard from "@/components/saju/SajuBoard";
import EmphasisText from "@/components/common/EmphasisText";
import ChatBubble from "@/components/saju/ChatBubble";
import ResultUpsell from "@/components/upsell/ResultUpsell";
import RevisitSheet from "@/components/push/RevisitSheet";
import SurveyResultCard from "@/components/survey/SurveyResultCard";
import { extractClosingLine } from "@/lib/saju/closing";
import { stripRecoMarkers } from "@/lib/reco-utils";
import { stripPillarMarkers } from "@/lib/saju/talk/pillar-marker";
import { depthFromProduct, concernFromTag } from "@/lib/saju/talk/types";
import { SAJU_CONCERN_KEY } from "@/lib/saju/talk/entry";
import type { SajuResult } from "@/lib/saju/calc";
import Icon from "@/components/common/Icon";
import ShareClosedScreen from "@/components/common/ShareClosedScreen";
import { closedResultView, type ClosedResultView } from "@/lib/consult-share-closed";
import { CONVERSATION_DELETED_STATUS } from "@/lib/consent/client";
import ConversationDeletedScreen from "@/components/consent/ConversationDeletedScreen";

export default function ResultPage() {
  return (
    <Suspense fallback={null}>
      <ResultPageInner />
    </Suspense>
  );
}

interface MessageRow {
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

interface FetchData {
  reading: {
    id: string;
    question: string;
    sajuData: SajuResult;
    starsSpent: number;
    hasSensitive: boolean;
    createdAt: string;
    sajuProduct?: string | null;
    emotionTag?: string | null;
  };
  messages: MessageRow[];
}

function ResultPageInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const id = sp.get("id");
  const [data, setData] = useState<FetchData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  // 남(비로그인·비소유자)이 연 결과 — 상담 결과 공유를 닫았다(운영자 12-11)
  const [closed, setClosed] = useState<ClosedResultView | null>(null);
  const [deleted, setDeleted] = useState(false);

  // 결과 페이지에서 뒤로가기 → 진행 중이던 대화창으로는 돌아갈 수 없으니 내 고민톡으로 보낸다.
  useEffect(() => {
    window.history.pushState({ sajuResult: true }, "");
    const onPop = () => {
      router.replace("/readings");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [router]);

  useEffect(() => {
    if (!id) {
      setError("리딩 정보가 없어");
      return;
    }
    void fetch(`/api/readings/${id}`, { cache: "no-store" })
      .then(async (r) => {
        // 비로그인 또는 비소유자(옛 공유 링크) — '공유가 끝난 결과' 안내(비로그인은 로그인 길까지)
        const closedView = closedResultView(r.status, `/saju/result?id=${id}`);
        if (closedView) {
          setClosed(closedView);
          return null;
        }
        if (r.status === CONVERSATION_DELETED_STATUS) {
          setDeleted(true);
          return null;
        }
        if (!r.ok) {
          const d = await r.json().catch(() => ({}));
          setError(d?.error || "결과를 불러오지 못했어");
          return null;
        }
        return r.json();
      })
      .then((d) => {
        if (d) {
          setData(d as FetchData);
          // 결과 화면 열람 마킹 (완료 퍼널 계량용, fire-and-forget)
          void fetch(`/api/readings/${id}`, { method: "POST" }).catch(() => {});
        }
      })
      .catch(() => setError("연결이 흔들렸어"));
  }, [id]);

  if (closed) return <ShareClosedScreen loginHref={closed.loginHref} />;
  if (deleted) return <ConversationDeletedScreen />;

  if (error) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center px-5 text-center">
        <p className="text-14 text-text-light mb-4">{error}</p>
        <Link
          href="/fortune"
          className="btn btn-primary btn-md"
        >
          사주 운세 보러가기
        </Link>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="flex flex-1 items-center justify-center px-5">
        <p className="text-text-light text-14">결과 불러오는 중…</p>
      </main>
    );
  }

  const { reading } = data;
  // [END] + [RECO:] 마커 제거한 메시지로 통일 (한마디 추출 + 다시보기 둘 다)
  // 사주톡이면 [PILLAR:] 표시도 지운다(대화 화면이 쓰는 표시 — 다시보기엔 글만)
  const talkDepth = depthFromProduct(reading.sajuProduct ?? null);
  const talkConcern = talkDepth ? concernFromTag(reading.emotionTag ?? null) : null;
  const messages = data.messages.map((m) => ({
    ...m,
    content: m.role === "assistant"
      ? (talkDepth ? stripPillarMarkers : (t: string) => t)(stripRecoMarkers(m.content.replace(/\[END\]\s*$/, ""))).trim()
      : m.content,
  }));
  const closingLine = extractClosingLine(messages);
  const saju = reading.sajuData;
  // W3: [END] 없이 증발한(stale) 리딩 — "이어서 대화하기" 보조 버튼 노출용 (strip 전 원본에서 판정)
  const ended = data.messages.some(
    (m) => m.role === "assistant" && m.content.includes("[END]")
  );

  // 다시 볼 날(앱) — 타로 결과와 같은 자리: 한마디 카드 맨 아래, 한마디가 없으면 다시보기 아래 혼자(운영자 11-22).
  // 이 화면은 소유자만 불러온다
  const revisit = (inline: boolean) => (
    <RevisitSheet readingId={reading.id} autoOpen={!reading.hasSensitive} inline={inline} />
  );

  return (
    // selectable — 앱에서도 결과 본문은 복사할 수 있게(버튼·링크는 globals.css 가 다시 막는다)
    <main className="selectable flex flex-1 flex-col items-center py-10 w-full animate-fade-in">
      <div className="w-full max-w-md mx-auto px-5 mb-5 flex items-center justify-between">
        {sp.get("from") === "history" ? (
          <button onClick={() => router.back()} className="web-only text-12 text-text-light">
            ‹ 뒤로
          </button>
        ) : (
          <Link href="/" className="web-only text-12 text-text-light">
            ‹ 홈으로
          </Link>
        )}
        {/* ml-auto — 앱에서 왼쪽(‹ 뒤로/홈으로, web-only)이 숨어도 날짜는 오른쪽에 */}
        <div className="ml-auto text-11 text-text-light">
          {new Date(reading.createdAt).toLocaleDateString("ko-KR")}
        </div>
      </div>

      <div className="w-full max-w-md mx-auto px-5 mb-6 text-center">
        <h1 className="font-display text-22 font-bold text-eye-purple">
          별콩이와 나눈 풀이
        </h1>
      </div>

      {/* 사주판 */}
      <SajuBoard saju={saju} hideUnknownHour={!!talkDepth} />

      {/* 고민 */}
      <div className="w-full max-w-md mx-auto px-5 mt-6">
        <div className="card">
          <div className="text-11 font-bold text-text-light mb-1">
            그날의 고민
          </div>
          <p className="text-13 text-eye-purple leading-relaxed whitespace-pre-wrap">
            {reading.question}
          </p>
        </div>
      </div>

      {/* 별콩이가 전하는 한마디 */}
      {closingLine && (
        <div className="w-full max-w-md mx-auto px-5 mt-4">
          {/* 타로 결과와 같은 카드(❝ 장식 뺌 · ** 는 강조 · 본문 15) — 운영자 11-22 시안14 A */}
          <div className="bg-white rounded-2xl shadow-card p-5">
            <div className="flex items-center gap-2 mb-2">
              <Image
                src="/byeolkong-cheer.png"
                alt="별콩이"
                width={28}
                height={28}
              />
              <span className="text-12 font-bold text-eye-purple">
                별콩이가 전하는 한마디
              </span>
            </div>
            <p className="text-15 text-eye-purple leading-relaxed">
              <EmphasisText text={closingLine} />
            </p>
            {revisit(true)}
          </div>
        </div>
      )}

      {/* 대화 다시보기 */}
      <div className="w-full max-w-md mx-auto px-5 mt-4">
        <button
          onClick={() => setShowHistory((v) => !v)}
          className="btn btn-secondary btn-lg"
        >
          대화 전체 다시보기 <Icon name="chev_d" size={14} className={showHistory ? "rotate-180" : ""} />
        </button>
        {showHistory && (
          <div className="card mt-3">
            {messages.map((m, i) => (
              <ChatBubble
                key={i}
                role={m.role}
                content={m.content}
                isFirstInTurn={
                  m.role === "assistant" &&
                  (i === 0 || messages[i - 1].role !== "assistant")
                }
              />
            ))}
          </div>
        )}
      </div>

      {/* W3: 미완료(증발) 리딩 — 대화 복귀 경로 보존 */}
      {!ended && (
        <div className="w-full max-w-md mx-auto px-5 mt-3">
          <Link
            href={`/saju/reading?id=${reading.id}`}
            className="btn btn-secondary btn-lg"
          >
            이어서 대화하기
          </Link>
        </div>
      )}

      {/* 사주톡 — 같은 고민 칸으로 다시 입구부터(고민 글은 새로 쓴다) */}
      {talkConcern && (
        <div className="w-full max-w-md mx-auto px-5 mt-3">
          <button
            type="button"
            onClick={() => {
              sessionStorage.setItem(SAJU_CONCERN_KEY, talkConcern);
              router.push("/saju/concern");
            }}
            className="btn btn-primary btn-lg"
          >
            같은 고민으로 다시 보기
          </button>
        </div>
      )}

      {/* 공유는 닫았다 — 공유 글에 손님 고민이 실렸다(운영자 12-11) */}
      {!closingLine && revisit(false)}

      {/* ③ 무료 크로스셀 — 맨 아래 */}
      <ResultUpsell variant="counsel" />

      <SurveyResultCard />
    </main>
  );
}
