"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import SajuBoard from "@/components/saju/SajuBoard";
import EmphasisText from "@/components/common/EmphasisText";
import ChatBubble from "@/components/tarot/ChatBubble";
import ConcernQuote from "@/components/tarot/ConcernQuote";
import NightPanel from "@/components/consult/NightPanel";
import { sajuConcernTitle } from "@/components/saju/talk/SajuConcernCard";
import DepthIcon from "@/components/saju/talk/DepthIcon";
import Sheet from "@/components/common/Sheet";
import OverlayCloseButton from "@/components/common/OverlayCloseButton";
import { parseIntoBubbles } from "@/lib/tarot/bubbles";
import { replayMessages } from "@/lib/tarot/replay";
import { homeSajuItem } from "@/lib/home/home-layout";
import { latestOnSaleYear } from "@/lib/fortune/yearly";
import { trackUiEvent } from "@/lib/analytics/ui-events";
import ResultUpsell from "@/components/upsell/ResultUpsell";
import { tarotCounselCard } from "@/components/upsell/cross-cards";
import RevisitSheet from "@/components/push/RevisitSheet";
import SurveyResultCard from "@/components/survey/SurveyResultCard";
import { extractClosingLine } from "@/lib/saju/closing";
import { stripRecoMarkers } from "@/lib/reco-utils";
import { stripPillarMarkers } from "@/lib/saju/talk/pillar-marker";
import { SAJU_TALK_PRICE, depthFromProduct, depthLabel, concernFromTag } from "@/lib/saju/talk/types";
import { SAJU_CONCERN_KEY, saveSajuTalkDraft } from "@/lib/saju/talk/entry";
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
    sajuData: SajuResult & {
      partner?: { saju: SajuResult; name: string };
      talk?: { visit?: { subjectIsSelf?: boolean } };
    };
    starsSpent: number;
    hasSensitive: boolean;
    createdAt: string;
    sajuProduct?: string | null;
    emotionTag?: string | null;
  };
  /** 상담한 사주의 주인 — 다른 사람 사주로 본 상담이면 판 위에 이름(운영자 12-13) */
  profile?: { display_name?: string | null } | null;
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
  // 한마디는 타로 결과와 같은 규칙 — 끝인사·'다음엔 이어서 보자'·대답 말투를 떼고 요약 문단을(운영자 12-13)
  const closingLine = extractClosingLine(messages, { excludeInvite: true });
  const saju = reading.sajuData;
  const partner = talkDepth ? (saju.partner ?? null) : null;
  const subjectIsSelf = reading.sajuData.talk?.visit?.subjectIsSelf !== false;
  // 다른 사람 사주로 본 상담 — 판이 누구 것인지 이름을 단다(프로필을 지웠으면 '그 사람')
  const subjectName = talkDepth && !subjectIsSelf ? (data.profile?.display_name?.trim() || "그 사람") : null;
  // 끊긴 대화의 '이어서 대화하기'는 뺐다 — 타로 결과와 같다(결과 화면에 오면 결과로 끝, 사주톡 타로 흐름 12-13).
  // 끝나지 않은 상담도 마지막 답 뒤 6시간 안이면 보관함이 대화 화면으로 보낸다. 그 뒤엔 결과로 끝(타로와 같은 동작)
  const createdAt = new Date(reading.createdAt);

  // 다시 볼 날(앱) — 타로 결과와 같은 자리: 한마디 카드 맨 아래, 한마디가 없으면 다시보기 아래 혼자(운영자 11-22).
  // 이 화면은 소유자만 불러온다
  const revisit = (inline: boolean) => (
    <RevisitSheet readingId={reading.id} autoOpen={!reading.hasSensitive} inline={inline} />
  );

  return (
    // selectable — 앱에서도 결과 본문은 복사할 수 있게(버튼·링크는 globals.css 가 다시 막는다)
    <main className="selectable flex flex-1 flex-col items-center py-10 w-full animate-fade-in">
      {/* 맨 위 — 타로 결과와 같은 짜임: 큰 칸 그림 · 칸 이름 · 날짜·깊이 한 줄 · 그날의 고민(사주톡 타로 흐름 12-13).
          칸이 없는 옛 사주 상담은 제목만 */}
      <div className="w-full max-w-md mx-auto px-5 mb-6">
        {/* 맨 위 그림 = 풀이 고르기의 깊이 그림(보관함 목록과 같다, 운영자 12-13) */}
        {talkConcern && talkDepth && (
          <div className="flex justify-center mb-2">
            <DepthIcon concern={talkConcern} depth={talkDepth} size={52} at={createdAt} />
          </div>
        )}
        <h1 className="font-display text-20 text-eye-purple text-center text-balance break-keep">
          {talkConcern ? sajuConcernTitle(talkConcern, createdAt) : "별콩이와 나눈 풀이"}
        </h1>
        <p className="text-13 text-text-light text-center mt-1 mb-4">
          {`${createdAt.getMonth() + 1}월 ${createdAt.getDate()}일`}
          {talkConcern && talkDepth
            ? ` · ${depthLabel(talkConcern, talkDepth, subjectIsSelf)}`
            : ""}
        </p>
        {reading.question && <ConcernQuote text={reading.question} />}
      </div>

      {/* 사주판 — 밤하늘 판(타로 결과의 카드 판 자리). 상대 고민이면 둘 */}
      <div className="w-full max-w-md mx-auto px-5">
        <NightPanel>
          {partner ? (
            <div className="flex flex-col gap-4">
              <div>
                <p className="text-11 font-bold text-white/70 text-center mb-2">나</p>
                <SajuBoard saju={saju} compact blankUnknownHour onNight />
              </div>
              <div>
                <p className="text-11 font-bold text-white/70 text-center mb-2">{partner.name}</p>
                <SajuBoard saju={partner.saju} compact blankUnknownHour onNight />
              </div>
            </div>
          ) : (
            <>
              {subjectName && <p className="text-11 font-bold text-white/70 text-center mb-2">{subjectName}</p>}
              <SajuBoard saju={saju} compact blankUnknownHour={!!talkDepth} onNight />
            </>
          )}
        </NightPanel>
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

      {/* 대화 다시보기 — 가벼운 글자 버튼, 누르면 시트(타로 결과와 같다) */}
      <div className="w-full max-w-md mx-auto px-5 mt-2">
        <button type="button" onClick={() => setShowHistory(true)} className="btn btn-text btn-md w-full text-14 text-text-light">
          대화 전체 다시보기 <Icon name="chev_r" size={14} />
        </button>
      </div>
      {showHistory && (
        <Sheet
          label="대화 다시보기"
          onClose={() => setShowHistory(false)}
          z={80}
          panelClassName="bg-cream rounded-t-3xl sm:rounded-3xl h-[88vh] flex flex-col"
        >
          <div className="flex items-center px-5 pt-1 sm:pt-5 pb-3">
            <p className="flex-1 font-display text-17 text-eye-purple">대화 다시보기</p>
            <OverlayCloseButton
              aria-label="닫기"
              className="w-8 h-8 rounded-full flex items-center justify-center text-text-light hover:bg-lilac-soft/50"
            >
              <Icon name="close" size={18} />
            </OverlayCloseButton>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(env(safe-area-inset-bottom),24px)]">
            {/* 맨 앞 내 말이 그날의 고민과 같으면 뺀다(위 고민과 겹친다) */}
            {replayMessages(messages, reading.question ?? "").map((m, i) =>
              m.role === "user" ? (
                <ChatBubble key={i} role="user" content={m.content} />
              ) : (
                <div key={i}>
                  {parseIntoBubbles(m.content).map((b, bI) => (
                    <ChatBubble
                      key={`${i}-${bI}`}
                      role="assistant"
                      content={b.text}
                      showAvatar={bI === 0}
                      showName={bI === 0}
                    />
                  ))}
                </div>
              ),
            )}
          </div>
        </Sheet>
      )}

      {/* 공유는 닫았다 — 공유 글에 손님 고민이 실렸다(운영자 12-11) */}
      {!closingLine && revisit(false)}

      {/* 다음 — '이 고민으로 사주 다시 보기'를 추천 묶음 맨 위에(타로 결과의 '카드 다시 뽑기'와 같은 자리).
          고민 글은 그대로 넘기고 풀이 고르기(②)부터. 칸이 없는 옛 사주 상담은 추천만 */}
      <ResultUpsell
        variant="counsel"
        title="다음엔 뭐 볼래?"
        lead={
          talkConcern
            ? {
                href: "/saju/pick",
                emoji: "",
                fortuneType: homeSajuItem(talkConcern).icon ?? "saju_2027",
                fortuneYear: homeSajuItem(talkConcern).icon ? undefined : latestOnSaleYear(new Date()),
                label: "이 고민으로 사주 다시 보기",
                tagline: "고민은 그대로, 풀이 깊이만 다시 골라",
                badge: `별 ${SAJU_TALK_PRICE.light}부터`,
                gradient: "#EFEAF6",
                onClick: () => {
                  trackUiEvent("result_cta_clicked", { readingId: reading.id, meta: { cta: "new", surface: "saju" } });
                  sessionStorage.setItem(SAJU_CONCERN_KEY, talkConcern);
                  saveSajuTalkDraft(sessionStorage, {
                    concern: talkConcern,
                    question: reading.question.slice(0, 500),
                    depth: null,
                    partnerProfileId: undefined,
                  });
                },
              }
            : undefined
        }
        also={talkConcern ? [tarotCounselCard("같은 고민, 이번엔 타로 카드 뽑아 별콩이랑 상담해봐")] : undefined}
      />

      <SurveyResultCard />
    </main>
  );
}
