// readings 단건 조회 — result + mypage 가 사용.
// 소유권 검증 + messages 같이 반환 + 강제 종료선에서 닫힌 타로 대화의 재개 제안 자격(reopen).

import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { getSession } from "@/lib/session";
import { tarotEndState, reopenOptions } from "@/lib/tarot/reopen";
import { conversationsClearedAt, isConversationDeleted } from "@/lib/consent/conversations";
import { CONVERSATION_DELETED_STATUS } from "@/lib/consent/client";
import { logError } from "@/lib/logger";
import { readingMaterial } from "@/lib/saju/talk/reading-material";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { userId } = await getSession();
  if (!userId) {
    return NextResponse.json({ error: "Login required" }, { status: 401 });
  }

  const supabase = getServiceSupabase();
  const { data: reading, error } = await supabase
    .from("readings")
    .select(
      "id, user_id, profile_id, question, saju_data, saju_product, consultation_type, spread_type, spread_category, emotion_tag, drawn_cards, stars_spent, has_sensitive, next_reco, created_at, relationship_id, extra_turns, clarifier_count"
    )
    .eq("id", id)
    .maybeSingle();

  if (error || !reading) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (reading.user_id !== userId) {
    return NextResponse.json({ error: "not_authorized" }, { status: 403 });
  }

  // 동의 거부·정리로 대화를 지운 상담 — 화면은 '지운 대화' 안내만(고민·대화가 없어 결과·이어하기를 그릴 수 없다)
  let clearedAt: string | null = null;
  try {
    clearedAt = await conversationsClearedAt(supabase, userId);
  } catch (err) {
    await logError(err, { route: "/api/readings/[id]", userId, extra: { step: "consent_cleanup_lookup" } });
  }
  if (isConversationDeleted(reading, clearedAt)) {
    return NextResponse.json({ error: "conversation_deleted" }, { status: CONVERSATION_DELETED_STATUS });
  }

  const { data: messages } = await supabase
    .from("messages")
    .select("role, content, created_at")
    .eq("reading_id", reading.id)
    .order("created_at", { ascending: true })
    .order("role", { ascending: false });

  // 강제 종료선에서 닫힌 타로 대화의 재개 제안 자격 (spec §3-4) — 서버 판정, 클라 신뢰 X
  const { endedAtAbsCap } = tarotEndState(
    (messages ?? []).filter((m) => m.role === "assistant").map((m) => m.content as string),
    reading,
  );
  const reopen = reopenOptions({
    endedAtAbsCap,
    hasSensitive: reading.has_sensitive === true,
    extraTurns: reading.extra_turns ?? 0,
    clarifierCount: reading.clarifier_count ?? 0,
  });

  const { data: profile } = await supabase
    .from("user_profiles")
    .select(
      "display_name, relation_type, birth_date, birth_time, is_lunar_input, is_leap_month, gender"
    )
    .eq("id", reading.profile_id)
    .maybeSingle();

  // 사주톡 — 별콩이가 [PILLAR:키] 로 밝힐 수 있는 기둥 목록(채팅 라우트와 같은 재료 계산). 사주톡이 아니면 null
  // 화면 표시용 값이라 계산이 터져도 조회 전체를 500 으로 만들지 않는다(채팅 라우트는 엄격 그대로)
  let talkPillarKeys: string[] | null = null;
  try {
    talkPillarKeys = readingMaterial({
      saju_data: reading.saju_data,
      saju_product: reading.saju_product as string | null,
      created_at: reading.created_at as string,
      clarifier_count: (reading.clarifier_count ?? 0) as number,
    })?.pillarKeys ?? null;
  } catch (err) {
    await logError(err, { route: "/api/readings/[id]", userId, extra: { step: "talk_pillar_keys" } });
  }

  return NextResponse.json({
    reading: {
      id: reading.id,
      question: reading.question,
      sajuData: reading.saju_data,
      consultationType: reading.consultation_type,
      spreadType: reading.spread_type,
      spreadCategory: reading.spread_category,
      emotionTag: reading.emotion_tag,
      drawnCards: reading.drawn_cards,
      starsSpent: reading.stars_spent,
      hasSensitive: reading.has_sensitive,
      nextReco: reading.next_reco ?? null,
      createdAt: reading.created_at,
      relationshipId: reading.relationship_id ?? null,
      sajuProduct: (reading.saju_product as string | null) ?? null,
      talkPillarKeys,
    },
    profile,
    messages: messages ?? [],
    reopen,
  });
}

// 결과 화면 열람 마킹 — 소유자가 result 페이지를 처음 열 때 1회. 완료 퍼널의 "결과 열람" 단계.
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { userId } = await getSession();
  if (!userId) {
    return NextResponse.json({ error: "Login required" }, { status: 401 });
  }
  const supabase = getServiceSupabase();
  const { data: reading } = await supabase
    .from("readings")
    .select("id, user_id, result_viewed_at")
    .eq("id", id)
    .maybeSingle();
  if (!reading) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (reading.user_id !== userId) {
    return NextResponse.json({ error: "not_authorized" }, { status: 403 });
  }
  // 최초 열람만 기록 (첫 열람 시점 보존, 재방문으로 덮어쓰지 않음)
  if (!reading.result_viewed_at) {
    await supabase
      .from("readings")
      .update({ result_viewed_at: new Date().toISOString() })
      .eq("id", id);
  }
  return NextResponse.json({ ok: true });
}

// 고민톡 단건 삭제 — 소유권 검증 후 messages 먼저, 그다음 reading 삭제.
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { userId } = await getSession();
  if (!userId) {
    return NextResponse.json({ error: "Login required" }, { status: 401 });
  }

  const supabase = getServiceSupabase();
  const { data: reading } = await supabase
    .from("readings")
    .select("id, user_id")
    .eq("id", id)
    .maybeSingle();

  if (!reading) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (reading.user_id !== userId) {
    return NextResponse.json({ error: "not_authorized" }, { status: 403 });
  }

  await supabase.from("messages").delete().eq("reading_id", id);
  const { error } = await supabase.from("readings").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
