// 동의 저장 — 필수 3개(age14·terms·sensitive)가 모두 와야 기록한다. 광고(ad)는 기존 ad_consents 로만.
import { NextRequest, NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { getSession } from "@/lib/session";
import { logError } from "@/lib/logger";
import { recordConsents } from "@/lib/consent/gate";
import { deleteConversations, refusalDeletePending } from "@/lib/consent/conversations";
import { REQUIRED_ITEMS, type ConsentItem } from "@/lib/consent/versions";
import { isSameOriginRequest } from "@/lib/consent/csrf";
import { parseAppUserAgent } from "@/lib/app-bridge/protocol";
import { getAdConsent, setAdConsent } from "@/lib/push/store";
import { noticeOf } from "@/lib/push/user-api";
import { grantPendingReferral } from "@/lib/referral/referral";
import { supabaseReferralDb } from "@/lib/referral/supabase-db";
import { chargeStars } from "@/lib/stars";

const ROUTE = "/api/consent";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "csrf_blocked" }, { status: 403 });

  const { userId } = await getSession();
  if (!userId) return NextResponse.json({ error: "Login required" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const { items, ad } = (body ?? {}) as { items?: unknown; ad?: unknown };
  if (!Array.isArray(items) || typeof ad !== "boolean") {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  if (!items.every((i) => (REQUIRED_ITEMS as readonly unknown[]).includes(i))) {
    return NextResponse.json({ error: "invalid_items" }, { status: 400 });
  }
  const given = new Set(items as ConsentItem[]);
  if (!REQUIRED_ITEMS.every((i) => given.has(i))) {
    return NextResponse.json({ error: "required_missing" }, { status: 400 });
  }

  const db = getServiceSupabase();
  const platform = parseAppUserAgent(request.headers.get("user-agent"))?.platform ?? "web";
  try {
    // 동의를 끈 뒤 대화 삭제가 아직 안 끝났으면(삭제 실패 → '곧 지울게') 다시 동의하기 전에 마저 지운다.
    // 끈 동안엔 상담을 못 하니 남은 것은 전부 철회 때 지울 것이다. 못 지우면 동의도 저장하지 않는다(동의하면 크론이 건너뛴다)
    if (await refusalDeletePending(db, userId)) await deleteConversations(db, userId, "refused");
    await recordConsents(db, userId, [...REQUIRED_ITEMS], "granted", { screen: "consent_gate", platform });
  } catch (err) {
    await logError(err, { route: ROUTE, userId });
    return NextResponse.json({ error: "save_failed" }, { status: 500 });
  }

  // 친구 초대 별 — 동의가 끝난 지금 대기 초대를 지급. 실패해도 동의 저장은 성공으로 답한다(로그만)
  try {
    await grantPendingReferral(supabaseReferralDb(db), chargeStars, userId);
  } catch (err) {
    await logError(err, { route: ROUTE, userId, extra: { step: "referral_grant" } });
  }

  // 광고 동의는 덤 — 실패해도 필수 동의 저장은 성공으로 답한다. 동의가 새로 생긴 때만 결과 통지(법정)를 내려준다.
  let adNotice: ReturnType<typeof noticeOf> = null;
  if (ad) {
    try {
      const cur = await getAdConsent(userId, db);
      if (cur?.status !== "granted") {
        const r = await setAdConsent(userId, true, "consent_screen", null, db);
        if (r.ok) adNotice = noticeOf(r);
      }
    } catch (err) {
      await logError(err, { route: ROUTE, userId, extra: { step: "ad_consent" } });
    }
  }
  return NextResponse.json({ ok: true, adNotice });
}
