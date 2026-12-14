// 사주톡 시작 — 서버가 저장된 프로필로 사주를 계산하고 readings 한 행을 만든 뒤 깊이별 별을 뺀다.
// (옛 /api/readings 사주 경로는 클라가 보낸 사주를 믿었다 — 여기선 프로필 id 만 받는다.)
// 순서: 세션 → 동의 → 스위치 → body → 프로필(소유·생일) → 중복 → 잔액 → 지난 상담·차례(참조만) → insert → 차감(확정 부족이면 행 삭제, 결과 불명이면 열어 둠).
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { requireConsent } from "@/lib/consent/require";
import { getServiceSupabase } from "@/lib/supabase";
import { spendStars, getStarBalance } from "@/lib/stars";
import { findRecentDuplicateReading } from "@/lib/reading-dedupe";
import { calcSaju, calcTemporalLuck, calcDaeun, baseDateForKst } from "@/lib/saju/calc";
import { profileRowToSajuInput } from "@/lib/saju/profile-input";
import { promptNameFor } from "@/lib/fortune/prompt-name";
import { conversationsClearedAt, isConversationDeleted } from "@/lib/consent/conversations";
import { kstDate } from "@/lib/admin-time";
import { PROMPT_VERSION } from "@/lib/prompt-version";
import { logError, ctxFromRequest } from "@/lib/logger";
import { sajuTalkClosedResponse } from "@/lib/saju/talk/open";
import {
  SAJU_TALK_PRICE,
  isTalkConcern,
  isTalkDepth,
  talkEmotionTag,
  talkProduct,
} from "@/lib/saju/talk/types";
import { resolveSajuTalkVisit, type PrevSajuReading } from "@/lib/saju/talk/visit";

export const dynamic = "force-dynamic";

const ROUTE = "/api/consultations/saju/start";
const PROFILE_COLUMNS =
  "id, display_name, is_primary, relation_type, birth_date, birth_time, is_lunar_input, is_leap_month, gender";

export async function POST(req: NextRequest) {
  const ctx = ctxFromRequest(req, { route: ROUTE });
  const { userId } = await getSession();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const blocked = await requireConsent(userId);
  if (blocked) return blocked;

  const closed = sajuTalkClosedResponse();
  if (closed) return closed;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  if (!isTalkConcern(body.concern)) return NextResponse.json({ error: "invalid_concern" }, { status: 400 });
  if (!isTalkDepth(body.depth)) return NextResponse.json({ error: "invalid_depth" }, { status: 400 });
  const concern = body.concern;
  const depth = body.depth;
  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (question.length < 1 || question.length > 500) {
    return NextResponse.json({ error: "invalid_question" }, { status: 400 });
  }
  const profileId = typeof body.profileId === "string" ? body.profileId : "";
  if (!profileId) return NextResponse.json({ error: "profile_required" }, { status: 400 });
  // null = 상대 생일 모름(내 사주로만) — 허용. undefined = 빠뜨림
  if (concern === "partner" && body.partnerProfileId === undefined) {
    return NextResponse.json({ error: "partner_required" }, { status: 400 });
  }
  if (
    concern === "partner" &&
    body.partnerProfileId !== null &&
    !(typeof body.partnerProfileId === "string" && body.partnerProfileId)
  ) {
    return NextResponse.json({ error: "invalid_partner" }, { status: 400 });
  }
  const partnerProfileId =
    concern === "partner" && typeof body.partnerProfileId === "string" && body.partnerProfileId
      ? body.partnerProfileId
      : null;
  if (partnerProfileId === profileId) return NextResponse.json({ error: "same_profile" }, { status: 400 });

  // 프로필 — 둘 다 내 것이고 생일이 있어야 한다(별을 빼기 전에 404)
  const supabase = getServiceSupabase();
  const ids = partnerProfileId ? [profileId, partnerProfileId] : [profileId];
  const { data: rows } = await supabase.from("user_profiles").select(PROFILE_COLUMNS).in("id", ids).eq("user_id", userId);
  const me = rows?.find((r) => r.id === profileId);
  const partner = partnerProfileId ? rows?.find((r) => r.id === partnerProfileId) : null;
  if (!me || !me.birth_date || (partnerProfileId && (!partner || !partner.birth_date))) {
    return NextResponse.json({ error: "profile_not_found" }, { status: 404 });
  }

  // 중복 생성 방어 — 더블클릭·재시도. 잔액 검사보다 먼저: 값과 딱 맞던 잔액이 이미 차감된 뒤의 재시도도 기존 상담을 돌려준다
  const dup = await findRecentDuplicateReading(
    userId,
    { emotionTag: talkEmotionTag(concern), question, sajuProduct: talkProduct(depth), profileId, partnerProfileId },
    ROUTE,
  );
  if (dup) {
    return NextResponse.json({
      id: dup.id,
      duplicate: true,
      cost: dup.starsSpent,
      balance: await getStarBalance(userId),
    });
  }

  const cost = SAJU_TALK_PRICE[depth];
  const balance = await getStarBalance(userId);
  if (balance < cost) {
    return NextResponse.json(
      { error: "Insufficient stars", code: "INSUFFICIENT_STARS", balance, required: cost },
      { status: 402 },
    );
  }

  // 지난 사주 상담(운세 리포트 제외) — NULL 태그 행이 not.like 에 버려지지 않게 is.null 을 같이 건다.
  // 동의 철회로 대화를 지운 상담은 빼고 센다(지워진 대화를 "지난번엔 ~" 으로 꺼내지 않게).
  // 차례에는 참조(prevReadingId)만 담는다 — 지난 고민 글·마무리는 채팅 라우트가 그때 읽는다(철회 삭제가 saju_data 를 안 본다)
  const { data: prevRows } = await supabase
    .from("readings")
    .select("id, emotion_tag, created_at, partner_profile_id:saju_data->partner->>profileId")
    .eq("user_id", userId)
    .eq("profile_id", profileId)
    .eq("consultation_type", "saju")
    .or("emotion_tag.is.null,emotion_tag.not.like.fortune:*")
    .order("created_at", { ascending: false })
    .limit(20);
  let clearedAt: string | null = null;
  try {
    clearedAt = await conversationsClearedAt(supabase, userId);
  } catch (err) {
    // 차례 판정만 흐려진다 — 채팅 라우트가 지워진 고민 글을 읽으면 '다른 고민'으로 내린다
    await logError(err, { ...ctx, userId, extra: { stage: "visit_cleared_at" } });
  }
  const livePrev = ((prevRows ?? []) as PrevSajuReading[]).filter((r) => !isConversationDeleted(r, clearedAt));
  const visit = resolveSajuTalkVisit(livePrev, concern, new Date(), me.is_primary === true, partnerProfileId);

  let sajuData: Record<string, unknown>;
  try {
    const myInput = profileRowToSajuInput(me as Parameters<typeof profileRowToSajuInput>[0]);
    const mySaju = calcSaju(myInput);
    const birthYear = myInput.year;
    const temporal = calcTemporalLuck(baseDateForKst(kstDate(new Date().toISOString())), birthYear);
    sajuData = { ...mySaju, temporal };
    if (concern === "work" && depth === "deep") sajuData.daeun = calcDaeun(myInput, 9);
    if (partner) {
      sajuData.partner = {
        saju: calcSaju(profileRowToSajuInput(partner as Parameters<typeof profileRowToSajuInput>[0])),
        name: promptNameFor(partner as Parameters<typeof promptNameFor>[0]) ?? partner.display_name,
        profileId: partnerProfileId,
      };
    }
    sajuData.talk = { concern, depth, birthYear, visit };
  } catch (err) {
    await logError(err, { ...ctx, userId, extra: { stage: "saju_calc" } });
    return NextResponse.json({ error: "saju_calc_failed" }, { status: 500 });
  }

  const { data: reading, error: rErr } = await supabase
    .from("readings")
    .insert({
      user_id: userId,
      profile_id: profileId,
      consultation_type: "saju",
      question,
      saju_data: sajuData,
      emotion_tag: talkEmotionTag(concern),
      stars_spent: cost,
      saju_product: talkProduct(depth),
      has_sensitive: false,
      prompt_version: PROMPT_VERSION,
    })
    .select("id")
    .single();
  if (rErr || !reading) {
    await logError(rErr ?? new Error("reading insert null"), { ...ctx, userId, extra: { stage: "reading_insert" } });
    return NextResponse.json({ error: rErr?.message ?? "reading_insert_failed" }, { status: 500 });
  }

  const spend = await spendStars(userId, cost, { readingId: reading.id, source: `saju_talk_${depth}` });
  if (!spend.success) {
    if (spend.reason === "insufficient") {
      await supabase.from("readings").delete().eq("id", reading.id);
      return NextResponse.json(
        { error: "Insufficient stars", code: "INSUFFICIENT_STARS", reason: spend.reason, balance: spend.balance, required: cost },
        { status: 402 },
      );
    }
    // 확정 부족이 아닌 실패(rpc_error 등) — 결과 불명: 차감이 커밋됐을 수 있다. 행을 지우면 별만 나가고 상담이 사라지니
    // 사용자에게 유리하게 열어 둔 채 성공 처리하고, star_transactions 와 대조할 수 있게 ERROR 로그를 남긴다(드문 공짜 구매는 받아들인다).
    console.error("[saju-start] 차감 결과 불명 → 성공 처리(spend_unknown_granted) — star_transactions 대조 필요:", {
      readingId: reading.id,
      userId,
      reason: spend.reason,
    });
    await logError(new Error(`spend_unknown_granted: ${spend.reason ?? "no reason"}`), {
      route: ROUTE,
      userId,
      extra: {
        stage: "spend_unknown_granted",
        readingId: reading.id,
        source: `saju_talk_${depth}`,
        cost,
        reason: spend.reason ?? null,
      },
    });
    return NextResponse.json({ id: reading.id, cost, balance: await getStarBalance(userId) });
  }

  return NextResponse.json({ id: reading.id, cost, balance: spend.balance });
}
