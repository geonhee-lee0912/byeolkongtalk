// app/api/relationship/slot/route.ts — 관계 슬롯 구매(2번째 상대부터)
import { NextResponse } from "next/server";
import { relationshipClosedResponse } from "@/lib/relationship/closed";
import { getSession } from "@/lib/session";
import { requireConsent } from "@/lib/consent/require";
import { purchaseSlot, getSlotInfo } from "@/lib/relationship/slots";

export const dynamic = "force-dynamic";

// GET — 슬롯 현황 조회([＋] 탭 시 무료/구매 판정). { allowed, used, canAddFree, nextCost }.
export async function GET() {
  const { userId } = await getSession();
  if (!userId)
    return NextResponse.json({ error: "Login required", code: "LOGIN_REQUIRED" }, { status: 401 });

  const slot = await getSlotInfo(userId);
  return NextResponse.json(slot);
}

export async function POST() {
  // 2026-11-21 서비스 종료 — 세션·DB·별 차감보다 먼저 거절(lib/relationship/closed.ts)
  const closed = relationshipClosedResponse();
  if (closed) return closed;
  const { userId } = await getSession();
  if (!userId)
    return NextResponse.json({ error: "Login required", code: "LOGIN_REQUIRED" }, { status: 401 });
  const blocked = await requireConsent(userId);
  if (blocked) return blocked;

  const res = await purchaseSlot(userId);
  if (!res.success) {
    const status = res.reason === "insufficient" ? 402 : 500;
    return NextResponse.json({ error: res.reason ?? "failed", balance: res.balance }, { status });
  }
  const slot = await getSlotInfo(userId);
  return NextResponse.json({
    success: true, balance: res.balance, allowed: slot.allowed, used: slot.used,
  });
}
