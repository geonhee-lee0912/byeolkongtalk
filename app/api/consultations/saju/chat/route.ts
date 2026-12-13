// 사주 풀이 채팅 — readingId 기반 컨텍스트 + Claude SSE 스트리밍 + messages INSERT.
//
// Phase 5 (e) 통합: 사용자 메시지 진입 시 resolveSensitive 게이트 → 확정 시 응답 헤더로
//   X-Sensitive-Category / Severity 박고 sensitive_alerts INSERT + readings.has_sensitive=true.
//   회색지대(medium/low)는 haiku 2차 판정을 스트림 전에 기다려 오탐 차단.
//
// Rate limit: 세션당 분당 20건 + IP당 분당 60건 (Claude API 비용 보호).
//
// 흐름:
//   1. 세션 + body 검증 (readingId + messages)
//   2. readings 조회 + 소유권 (user_id 매칭)
//   3. 사용자 마지막 메시지 sensitive 1차 감지 + 응답 헤더
//   4. messages 테이블에서 누적 assistant turn 수 + chars 계산
//   5. buildSystemMessage(saju + concern + 턴 메타) → streamChat
//   6. SSE response stream — chunk 받을 때마다 client 에 enqueue + 누적
//   7. stream 완료 시 user/assistant 메시지 INSERT + sensitive 후처리 (DB INSERT + Claude 2차)

import { NextRequest, NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { getSession } from "@/lib/session";
import { requireConsent } from "@/lib/consent/require";
import { purgeIfRefusedAfterSave } from "@/lib/consent/conversations";
import { buildSystemMessage, streamChat, computeWrapMode, computeTurnSignals } from "@/lib/claude";
import { CHAT_MODEL } from "@/lib/claude/model-registry";
import { checkRateLimit, getClientIp, maybeSweepExpired } from "@/lib/ratelimit";
import { logError, ctxFromRequest } from "@/lib/logger";
import {
  resolveSensitive,
  recordSensitiveAlert,
} from "@/lib/sensitive";
import type { SajuResult } from "@/lib/saju/calc";
import { isSajuProduct } from "@/lib/saju/products";
import {
  SAJU_TIMING_REQUEST_TEXT,
  depthFromProduct,
  isTalkConcern,
  talkThresholds,
} from "@/lib/saju/talk/types";
import { applyWrapBonuses } from "@/lib/tarot/thresholds";
import { dropEndIfPurchasedSince } from "@/lib/tarot/reopen";
import { readingMaterial, type TalkSajuData } from "@/lib/saju/talk/reading-material";
import { isTimingOfferCandidate, timingOfferedBefore } from "@/lib/saju/talk/offer";
import { visitForPrompt } from "@/lib/saju/talk/visit";
import { talkConcernLabel, type SajuTalkPromptInput } from "@/lib/saju/talk/prompt";
import { SELF_PROMPT_NAME, promptLabel, promptNameFor } from "@/lib/fortune/prompt-name";
import {
  CONVERGE_START_TURN,
  CONVERGE_START_CHARS,
  HARD_CAP_TURN,
  HARD_CAP_CHARS,
  ABS_TURN_CAP,
} from "@/lib/saju/constants";
import { extractClosingLine } from "@/lib/saju/closing";
import { sendCapiEvent, capiSignalsFromRequest } from "@/lib/meta-capi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ChatBody {
  readingId: string;
  messages: { role: "user" | "assistant"; content: string }[];
  /** "대화 마무리" 버튼 — 이번 턴 그레이스풀 종료([END]) 강제 */
  forceEnd?: boolean;
}

const MAX_MESSAGES = 60; // 임시 상향. 클라가 최근 40개만 전송(slice)하므로 방어 여유. 구 30은 15왕복에서 대화가 영구 차단되던 값.
const MAX_MESSAGE_LEN = 8000;

export async function POST(request: NextRequest) {
  const { userId } = await getSession();
  if (!userId) {
    return NextResponse.json({ error: "Login required" }, { status: 401 });
  }
  const blocked = await requireConsent(userId);
  if (blocked) return blocked;

  // Rate limit: Claude API 비용 보호 — 세션당 분당 20건 + IP당 분당 60건
  maybeSweepExpired();
  const ip = getClientIp(request);
  const bySession = checkRateLimit({
    namespace: "saju_chat_session",
    key: userId,
    max: 20,
    windowMs: 60_000,
  });
  const byIp = checkRateLimit({
    namespace: "saju_chat_ip",
    key: ip,
    max: 60,
    windowMs: 60_000,
  });
  if (!bySession.ok || !byIp.ok) {
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  let body: ChatBody;
  try {
    body = (await request.json()) as ChatBody;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (typeof body.readingId !== "string" || !body.readingId) {
    return NextResponse.json({ error: "readingId_required" }, { status: 400 });
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return NextResponse.json({ error: "messages_required" }, { status: 400 });
  }
  if (body.messages.length > MAX_MESSAGES) {
    return NextResponse.json({ error: "messages_too_long" }, { status: 400 });
  }
  for (const m of body.messages) {
    if (
      (m.role !== "user" && m.role !== "assistant") ||
      typeof m.content !== "string" ||
      m.content.length > MAX_MESSAGE_LEN
    ) {
      return NextResponse.json(
        { error: "invalid_message_format" },
        { status: 400 }
      );
    }
  }

  // 마지막 메시지는 user 여야 함 (assistant 응답을 받기 위함)
  const lastMessage = body.messages[body.messages.length - 1];
  if (lastMessage.role !== "user") {
    return NextResponse.json({ error: "last_must_be_user" }, { status: 400 });
  }

  const supabase = getServiceSupabase();

  // readings 조회 + 소유권 확인
  const { data: reading, error: rErr } = await supabase
    .from("readings")
    .select("id, user_id, profile_id, question, saju_data, emotion_tag, saju_product, previous_reading_id, continuation_mode, extra_turns, clarifier_count, has_sensitive, created_at")
    .eq("id", body.readingId)
    .maybeSingle();

  if (rErr || !reading) {
    return NextResponse.json(
      { error: "reading_not_found" },
      { status: 404 }
    );
  }
  if (reading.user_id !== userId) {
    return NextResponse.json({ error: "not_authorized" }, { status: 403 });
  }

  // 사주톡(saju_product talk_*)이면 새 경로 — 아니면 옛 사주 상품 경로 그대로
  const talkDepth = depthFromProduct(reading.saju_product as string | null);
  const sajuData = reading.saju_data as TalkSajuData;
  if (talkDepth && (!sajuData?.talk || !isTalkConcern(sajuData.talk.concern) || !sajuData.talk.visit)) {
    // 시작 라우트가 항상 채운다 — 없으면 스트림·DB 쓰기 전에 명시적으로 실패
    return NextResponse.json({ error: "talk_data_missing" }, { status: 500 });
  }

  // 누적 assistant turn 수 + chars 계산 (DB 의 messages 기준)
  const { data: pastMessages } = await supabase
    .from("messages")
    .select("role, content")
    .eq("reading_id", reading.id)
    .order("created_at", { ascending: true });

  const assistantTurnsSoFar =
    pastMessages?.filter((m) => m.role === "assistant").length ?? 0;
  const cumulativeAssistantChars =
    pastMessages?.reduce(
      (acc, m) =>
        m.role === "assistant"
          ? acc + m.content.replace(/\[END\]\s*$/, "").length
          : acc,
      0
    ) ?? 0;

  // 이어가기면 부모 요약(지난 고민 + 마지막 한마디) 조회
  let continuation:
    | { prevQuestion: string; prevClosing: string | null; mode: "fresh" | "deep" }
    | null = null;
  if (reading.previous_reading_id) {
    const { data: parent } = await supabase
      .from("readings")
      .select("question")
      .eq("id", reading.previous_reading_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (parent) {
      const { data: parentMsgs } = await supabase
        .from("messages")
        .select("role, content")
        .eq("reading_id", reading.previous_reading_id)
        .order("created_at", { ascending: true });
      continuation = {
        prevQuestion: parent.question ?? "",
        prevClosing: extractClosingLine(
          (parentMsgs ?? []) as { role: "user" | "assistant"; content: string }[]
        ),
        mode: (reading.continuation_mode as "fresh" | "deep") ?? "deep",
      };
    }
  }

  // 업셀 보정 임계치 — extra_turns(연장) 반영 (옛 사주엔 clarifier 없음)
  // 사주톡은 깊이별 타로 배열 기준(talkThresholds) + 보너스 — 연장(extra_turns)·시기 더 짚기(clarifier_count +2턴/800자)는 타로와 같은 식(applyWrapBonuses)
  const extraTurns = (reading.extra_turns ?? 0) as number;
  const talkBase = talkDepth ? talkThresholds(talkDepth) : null;
  const thresholdOverride = talkBase
    ? applyWrapBonuses(talkBase, extraTurns, (reading.clarifier_count ?? 0) as number)
    : extraTurns > 0
      ? {
          convergeStartTurn: CONVERGE_START_TURN + extraTurns,
          convergeStartChars: CONVERGE_START_CHARS,
          hardCapTurn: HARD_CAP_TURN + extraTurns,
          hardCapChars: HARD_CAP_CHARS,
          absTurnCap: ABS_TURN_CAP + extraTurns,
        }
      : undefined;

  // 대화 연장 업셀 가능: extra_turns 0 + forceEnd 아님
  const extendAvailable = extraTurns === 0 && body.forceEnd !== true;

  // 강제 종료 턴 (마무리 버튼 or 절대 턴캡) — 모델이 [END] 빠뜨리면 서버가 보장
  const effAbsTurnCap = thresholdOverride?.absTurnCap ?? ABS_TURN_CAP;
  const mustEnd =
    body.forceEnd === true || assistantTurnsSoFar + 1 >= effAbsTurnCap;

  // wrap-mode — 클라 출구 nudge 발동 기준 (X-Wrap-Mode 헤더)
  const wrapMode = computeWrapMode(
    assistantTurnsSoFar + 1,
    cumulativeAssistantChars,
    {
      convergeStartTurn: thresholdOverride?.convergeStartTurn ?? CONVERGE_START_TURN,
      convergeStartChars: thresholdOverride?.convergeStartChars ?? CONVERGE_START_CHARS,
      hardCapTurn: thresholdOverride?.hardCapTurn ?? HARD_CAP_TURN,
      hardCapChars: thresholdOverride?.hardCapChars ?? HARD_CAP_CHARS,
      absTurnCap: effAbsTurnCap,
    }
  ).mode;

  // sensitive 게이트 감지 — high 는 regex 즉시 확정, 회색지대(medium/low)는 haiku 2차 판정을
  // 기다려 확정(오탐이면 null). 응답 헤더 + 위기 게이트용. 빌더 전에 계산.
  const sensitiveMatch = await resolveSensitive(lastMessage.content, { userId });
  // 위기 게이트: 이번 메시지 sensitive 또는 이전 턴에서 이미 has_sensitive → 자동 종료([END]/수렴) 억제(버튼 제외)
  const crisisActive = !!sensitiveMatch || reading.has_sensitive === true;

  const turnSignals = computeTurnSignals(pastMessages ?? [], lastMessage.content, {
    wrapMode,
    isFirstTurn: assistantTurnsSoFar === 0,
  });

  // 사주톡 — 재료는 상담 생성일(KST) 기준으로 매 턴 다시 계산(결정적). 시기 더 짚기를 샀으면 한 단계 위 시기 재료
  let talk: SajuTalkPromptInput | undefined;
  if (talkDepth && sajuData.talk) {
    const { concern, visit: storedVisit } = sajuData.talk;
    const clarifierCount = (reading.clarifier_count ?? 0) as number;
    const isFirstTurn = assistantTurnsSoFar === 0;
    // 같은 고민 다시 — 지난 고민 글·마무리 한 줄은 saju_data 에 없다(참조만). 같은 회원의 지난 상담에서 지금 읽는다.
    // 동의 철회로 지워졌으면 question 이 비어 visitForPrompt 가 '다른 고민'으로 내린다. 위기 신호가 있던 상담은 마무리를 안 읽는다
    let prev: { question: string | null; has_sensitive: boolean | null } | null = null;
    let prevMsgs: { role: "user" | "assistant"; content: string }[] = [];
    if (storedVisit.kind === "same" && storedVisit.prevReadingId) {
      const { data: prevRow } = await supabase
        .from("readings")
        .select("question, has_sensitive")
        .eq("id", storedVisit.prevReadingId)
        .eq("user_id", userId)
        .maybeSingle();
      prev = prevRow ?? null;
      if (prev?.question?.trim() && !prev.has_sensitive) {
        const { data: msgs } = await supabase
          .from("messages")
          .select("role, content")
          .eq("reading_id", storedVisit.prevReadingId)
          .order("created_at", { ascending: true });
        prevMsgs = (msgs ?? []) as { role: "user" | "assistant"; content: string }[];
      }
    }
    const visit = visitForPrompt(storedVisit, prev, prevMsgs);
    // 다른 사람 사주면 그 사람 이름으로(프로필이 지워졌으면 '이 사람') — 본인은 "너"
    let selfName = SELF_PROMPT_NAME;
    if (!visit.subjectIsSelf) {
      const { data: profile } = reading.profile_id
        ? await supabase
            .from("user_profiles")
            .select("display_name, is_primary, relation_type")
            .eq("id", reading.profile_id)
            .eq("user_id", userId)
            .maybeSingle()
        : { data: null };
      selfName = profile ? promptLabel(promptNameFor(profile), "이 사람") : "이 사람";
    }
    talk = {
      concern,
      depth: talkDepth,
      visit,
      // 비어 있을 수 없다 — 위에서 talk 정보를 확인했다. 계산은 조회 라우트와 같은 헬퍼 한 곳
      material: readingMaterial({
        saju_data: sajuData,
        saju_product: reading.saju_product as string | null,
        created_at: reading.created_at as string,
        clarifier_count: clarifierCount,
      })!,
      names: { self: selfName, partner: sajuData.partner ? promptLabel(sajuData.partner.name, "상대") : undefined },
      // 첫 풀이 턴의 사용자 말은 고민 본문이라 후보로 보지 않는다(타로와 같음). 마무리 버튼 턴도 제외
      timingOfferCandidate:
        !isFirstTurn &&
        body.forceEnd !== true &&
        isTimingOfferCandidate({
          userText: lastMessage.content,
          depth: talkDepth,
          concern: sajuData.talk.concern,
          clarifierCount,
          mode: wrapMode,
          crisis: crisisActive,
          alreadyOffered: timingOfferedBefore(
            (pastMessages ?? []).filter((m) => m.role === "assistant").map((m) => m.content)
          ),
        }),
      timingJustOpened: clarifierCount === 1 && lastMessage.content.trim() === SAJU_TIMING_REQUEST_TEXT,
      todayPillarHanja: sajuData.temporal?.day.hanja ?? "",
      thisMonthPillarHanja: sajuData.temporal?.month.hanja ?? "",
      concernLabel: talkConcernLabel(concern, new Date(reading.created_at as string)),
    };
  }

  const baseCtx = {
    saju: reading.saju_data as SajuResult,
    concernText: reading.question ?? "",
    emotionTag: reading.emotion_tag as string | null,
    turnSignals,
    assistantTurnsSoFar,
    cumulativeAssistantChars,
    forceEnd: body.forceEnd === true,
    crisisActive,
    continuation,
    extendAvailable,
    thresholdOverride,
  };
  const systemMessage = buildSystemMessage(
    talk
      ? { ...baseCtx, talk }
      : {
          ...baseCtx,
          sajuProduct: isSajuProduct(reading.saju_product)
            ? reading.saju_product
            : "today_letters",
        }
  );

  const responseHeaders: Record<string, string> = {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
    "X-Wrap-Mode": wrapMode,
  };
  if (sensitiveMatch) {
    responseHeaders["X-Sensitive-Category"] = sensitiveMatch.category;
    responseHeaders["X-Sensitive-Severity"] = String(sensitiveMatch.severity);
  }

  const encoder = new TextEncoder();
  let assistantText = "";

  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of streamChat(systemMessage, body.messages, undefined, {
          route: "/api/consultations/saju/chat",
          userId,
          extra: { readingId: reading.id },
        }, CHAT_MODEL)) {
          assistantText += chunk;
          controller.enqueue(encoder.encode(chunk));
        }

        // 빈 스트림 가드 — 텍스트 0자로 정상 종료한 턴(모델 빈 응답)을 성공으로
        // 취급해 빈 assistant 를 저장하지 않는다. catch 로 넘겨 턴 전체를 실패 처리.
        if (!assistantText.trim()) {
          throw new Error("empty_assistant_stream");
        }

        // 강제 종료 턴인데 모델이 [END] 를 빠뜨렸으면 서버가 붙여 종료를 보장
        // (마무리 버튼·절대 턴캡이 "안 눌린 것처럼" 보이는 상태 방지)
        // 단, 위기 대화(버튼 아님)면 자동 [END] 강제 주입을 억제 — §위기 [END]금지 코드 강제(3d)
        if (mustEnd && !(crisisActive && body.forceEnd !== true) && !assistantText.includes("[END]")) {
          const tail = "\n\n[END]";
          assistantText += tail;
          controller.enqueue(encoder.encode(tail));
        }

        // 다른 탭 경합 — 닫는 턴이면 저장 직전에 구매 횟수를 다시 읽는다(타로 채팅과 같은 처리). 스트림 도중 다른 탭에서
        // '이어서 4턴'·'시기 더 짚기'를 샀으면 [END] 를 저장하지 않는다(산 턴이 닫힌 채 남지 않게) · 재조회가 실패하면 종전대로 저장한다
        if (/\[END\]/i.test(assistantText)) {
          const { data: now } = await supabase
            .from("readings")
            .select("extra_turns, clarifier_count")
            .eq("id", reading.id)
            .maybeSingle();
          if (now) {
            assistantText = dropEndIfPurchasedSince(
              assistantText,
              { extraTurns, clarifierCount: (reading.clarifier_count ?? 0) as number },
              { extraTurns: now.extra_turns ?? 0, clarifierCount: now.clarifier_count ?? 0 },
            );
          }
        }

        // 스트림 완료 — user 마지막 메시지 + assistant 응답 둘 다 INSERT
        const turnTs = Date.now();
        await supabase.from("messages").insert([
          {
            reading_id: reading.id,
            role: "user",
            content: lastMessage.content,
            created_at: new Date(turnTs).toISOString(),
          },
          {
            reading_id: reading.id,
            role: "assistant",
            content: assistantText,
            turn_close: turnSignals.turnClose ?? null,
            created_at: new Date(turnTs + 1).toISOString(),
          },
        ]);

        // Meta CAPI 체험완료 — 이 유저의 첫 리딩이면 StartTrial. eventId=trial:{userId} 로 dedup.
        const { count: doneCount } = await supabase
          .from("readings")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId);
        if ((doneCount ?? 0) <= 1) {
          const signals = capiSignalsFromRequest(request);
          void sendCapiEvent({
            eventName: "StartTrial",
            userId,
            eventId: `trial:${userId}`,
            ...signals,
          });
        }

        // sensitive 후처리 (스트림 끝난 뒤 — 게이트에서 이미 확정된 매칭만 기록)
        if (sensitiveMatch) {
          // 기다린다 — 아래 철회 재확인보다 먼저 저장돼야 같이 지워진다(recordSensitiveAlert 는 오류를 삼킨다)
          await recordSensitiveAlert({
            match: sensitiveMatch,
            userId,
            readingId: reading.id,
            messageText: lastMessage.content,
          });
          await supabase
            .from("readings")
            .update({ has_sensitive: true })
            .eq("id", reading.id);
        }

        // 이 턴이 도는 사이 다른 탭·마이에서 민감정보 동의를 껐으면 방금 저장한 대화·위기 기록까지 지운다(저장을 다 끝낸 뒤에)
        try {
          await purgeIfRefusedAfterSave(supabase, userId);
        } catch (purgeErr) {
          await logError(purgeErr, ctxFromRequest(request, { route: "/api/consultations/saju/chat", userId, extra: { step: "consent_purge_after_save", readingId: reading.id } }));
        }

        controller.close();
      } catch (err) {
        await logError(
          err,
          ctxFromRequest(request, {
            route: "/api/consultations/saju/chat",
            userId,
            // 유저가 겪은 것: partialCharsShown=이 턴에 화면에 보인 별콩이 글자수
            // (0=로딩만 보다 에러 배너, >0=답이 이만큼 나오다 끊김). 이 턴은 DB 미저장 → 재전송 필요.
            extra: {
              readingId: reading.id,
              assistantTurnsSoFar,
              partialCharsShown: assistantText.length,
            },
          })
        );
        controller.error(err);
      }
    },
  });

  return new Response(stream, { headers: responseHeaders });
}
