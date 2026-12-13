// 사주톡 시작 — 서버가 저장된 프로필로 사주를 계산하고 readings 한 행을 만든 뒤 깊이별 별을 뺀다.
// (옛 /api/readings 사주 경로는 클라가 보낸 사주를 믿었다 — 여기선 프로필 id 만 받는다.)
// 순서: 세션 → 동의 → 스위치 → body → 프로필(소유·생일) → 잔액 → 중복 → 지난 상담·차례 → insert → 차감(실패면 행 삭제).
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { requireConsent } from "@/lib/consent/require";
import { getServiceSupabase } from "@/lib/supabase";
import { spendStars, getStarBalance } from "@/lib/stars";
import { findRecentDuplicateReading } from "@/lib/reading-dedupe";
import { calcSaju, calcTemporalLuck, calcDaeun, baseDateForKst } from "@/lib/saju/calc";
import { profileRowToSajuInput } from "@/lib/saju/profile-input";
import { promptNameFor } from "@/lib/fortune/prompt-name";
import { extractClosingLine } from "@/lib/saju/closing";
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

  const cost = SAJU_TALK_PRICE[depth];
  const balance = await getStarBalance(userId);
  if (balance < cost) {
    return NextResponse.json(
      { error: "Insufficient stars", code: "INSUFFICIENT_STARS", balance, required: cost },
      { status: 402 },
    );
  }

  // 중복 생성 방어 — 더블클릭·재시도
  const dup = await findRecentDuplicateReading(
    userId,
    { emotionTag: talkEmotionTag(concern), question, sajuProduct: talkProduct(depth), profileId },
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

  // 지난 사주 상담(운세 리포트 제외) — NULL 태그 행이 not.like 에 버려지지 않게 is.null 을 같이 건다
  const { data: prevRows } = await supabase
    .from("readings")
    .select("id, emotion_tag, question, created_at")
    .eq("user_id", userId)
    .eq("profile_id", profileId)
    .eq("consultation_type", "saju")
    .or("emotion_tag.is.null,emotion_tag.not.like.fortune:*")
    .order("created_at", { ascending: false })
    .limit(20);
  const visit = resolveSajuTalkVisit((prevRows ?? []) as PrevSajuReading[], concern, new Date(), me.is_primary === true);
  if (visit.kind === "same" && visit.prevReadingId) {
    const { data: prevMsgs } = await supabase
      .from("messages")
      .select("role, content")
      .eq("reading_id", visit.prevReadingId)
      .order("created_at", { ascending: true });
    visit.prevClosing = extractClosingLine((prevMsgs ?? []) as { role: "user" | "assistant"; content: string }[]);
  }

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
    await supabase.from("readings").delete().eq("id", reading.id);
    return NextResponse.json(
      { error: "Insufficient stars", code: "INSUFFICIENT_STARS", reason: spend.reason, balance: spend.balance, required: cost },
      { status: 402 },
    );
  }

  return NextResponse.json({ id: reading.id, cost, balance: spend.balance });
}
