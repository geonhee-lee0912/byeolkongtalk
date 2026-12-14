// 사주톡 '시기 더 짚기' 구매 — readings.clarifier_count 0→1 (1회) + 별 차감. 1이면 채팅 라우트가 시기 더 짚기를 연 것으로 본다.
// 순서: 세션 → 동의 → 스위치 → body → 소유권(404) → 사주톡 확인 → 깊게는 제외 → 종료 상태 → 이미 구매 → 잔액 → 슬롯 CAS → 차감.
// 슬롯을 차감 앞에 선점한다(더블탭이 별을 두 번 빼지 않게). 확정 부족이면 슬롯을 CAS 로 되돌리고 402, 그 밖의 차감 실패(결과 불명)는
// 슬롯을 연 채 성공 처리하고 ERROR 로그를 남긴다(spend_unknown_granted — 연장·보조 카드와 같이 사용자에게 유리하게).
import { NextRequest, NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { getSession } from "@/lib/session";
import { requireConsent } from "@/lib/consent/require";
import { getStarBalance, spendStars } from "@/lib/stars";
import { logError } from "@/lib/logger";
import { CLARIFIER_COST } from "@/lib/upsell";
import { loadTarotEndState } from "@/lib/tarot/reopen-server";
import { sajuTalkClosedResponse } from "@/lib/saju/talk/open";
import { hasTimingFromStart } from "@/lib/saju/talk/offer";
import { depthFromProduct, isTalkConcern } from "@/lib/saju/talk/types";

export const dynamic = "force-dynamic";

const ROUTE = "/api/consultations/saju/timing";

export async function POST(request: NextRequest) {
  const { userId } = await getSession();
  if (!userId) return NextResponse.json({ error: "Login required" }, { status: 401 });

  const blocked = await requireConsent(userId);
  if (blocked) return blocked;

  const closed = sajuTalkClosedResponse();
  if (closed) return closed;

  let body: { readingId?: unknown };
  try {
    body = (await request.json()) as { readingId?: unknown };
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const readingId = body && typeof body.readingId === "string" ? body.readingId : "";
  if (!readingId) return NextResponse.json({ error: "readingId_required" }, { status: 400 });

  const supabase = getServiceSupabase();
  const { data: reading, error: rErr } = await supabase
    .from("readings")
    .select("id, user_id, consultation_type, saju_product, has_sensitive, spread_type, extra_turns, clarifier_count, saju_data")
    .eq("id", readingId)
    .maybeSingle();
  // 남의 상담도 같은 404 — 있는지 없는지 알려 주지 않는다
  if (rErr || !reading || reading.user_id !== userId) {
    return NextResponse.json({ error: "reading_not_found" }, { status: 404 });
  }

  const depth = reading.consultation_type === "saju" ? depthFromProduct(reading.saju_product as string | null) : null;
  if (!depth) return NextResponse.json({ error: "not_saju_talk" }, { status: 400 });
  // 깊게·올해내년+시기까지는 달별 흐름을 처음부터 받는다 — 시기 더 짚기를 팔지 않는다
  const concern = (reading.saju_data as { talk?: { concern?: unknown } } | null)?.talk?.concern;
  if (hasTimingFromStart(isTalkConcern(concern) ? concern : "free", depth)) {
    return NextResponse.json({ error: "timing_not_offered" }, { status: 400 });
  }
  if (reading.has_sensitive) return NextResponse.json({ error: "sensitive_blocked" }, { status: 403 });

  // 종료 상태 — extend 와 같은 판정(사주는 endedAtAbsCap=false 라 끝났으면 재개 없이 400)
  const { state: endState, error: endErr } = await loadTarotEndState(supabase, reading);
  if (endErr) {
    await logError(endErr, { route: ROUTE, userId, extra: { stage: "end_state", readingId } });
    return NextResponse.json({ error: "end_state_error" }, { status: 500 });
  }
  if (endState.ended) return NextResponse.json({ error: "reading_already_ended" }, { status: 400 });

  if (((reading.clarifier_count as number | null) ?? 0) >= 1) {
    return NextResponse.json({ error: "timing_limit_reached" }, { status: 400 });
  }

  const balance = await getStarBalance(userId);
  if (balance < CLARIFIER_COST) {
    return NextResponse.json({ error: "Insufficient stars", code: "INSUFFICIENT_STARS", balance, required: CLARIFIER_COST }, { status: 402 });
  }

  // 슬롯 원자 선점 — 0 일 때만 1. 0행이면 다른 요청이 먼저 샀다(더블탭) → 차감 없이 409
  const { data: slotRows, error: slotErr } = await supabase
    .from("readings")
    .update({ clarifier_count: 1 })
    .eq("id", readingId)
    .eq("user_id", userId)
    .eq("clarifier_count", 0)
    .select("clarifier_count");
  if (slotErr) {
    await logError(slotErr, { route: ROUTE, userId, extra: { stage: "slot_atomic", readingId } });
    return NextResponse.json({ error: "slot_error" }, { status: 500 });
  }
  if (!slotRows || slotRows.length === 0) {
    return NextResponse.json({ error: "purchase_in_progress" }, { status: 409 });
  }

  const revertSlot = async () => {
    const { error } = await supabase
      .from("readings")
      .update({ clarifier_count: 0 })
      .eq("id", readingId)
      .eq("user_id", userId)
      .eq("clarifier_count", 1);
    if (error) await logError(error, { route: ROUTE, userId, extra: { stage: "slot_rollback", readingId } });
  };

  const spend = await spendStars(userId, CLARIFIER_COST, { readingId, source: "saju_timing" });
  if (!spend.success) {
    if (spend.reason === "insufficient") {
      await revertSlot();
      return NextResponse.json(
        { error: "Insufficient stars", code: "INSUFFICIENT_STARS", balance: spend.balance, required: CLARIFIER_COST },
        { status: 402 },
      );
    }
    // 확정 부족이 아닌 실패(rpc_error 등) — 결과 불명: 차감이 커밋됐을 수 있다. 연장·보조 카드와 같이 사용자에게 유리하게 열어 둔 채 성공 처리하고,
    // star_transactions 와 대조할 수 있게 ERROR 로그를 남긴다(안 커밋됐다면 공짜 구매 — 드물어 받아들인다).
    console.error("[saju-timing] 차감 결과 불명 → 성공 처리(spend_unknown_granted) — star_transactions 대조 필요:", { readingId, userId, reason: spend.reason });
    await logError(new Error(`spend_unknown_granted: ${spend.reason ?? "no reason"}`), {
      route: ROUTE,
      userId,
      extra: { stage: "spend_unknown_granted", readingId, source: "saju_timing", cost: CLARIFIER_COST, reason: spend.reason ?? null },
    });
    return NextResponse.json({ success: true, balance: await getStarBalance(userId) });
  }

  return NextResponse.json({ success: true, balance: spend.balance });
}
