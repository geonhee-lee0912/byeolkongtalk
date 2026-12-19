// 마이페이지용 — 내 초대 코드와 초대 현황
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getServiceSupabase } from "@/lib/supabase";
import { logError } from "@/lib/logger";
import { getOrCreateReferralCode } from "@/lib/referral/referral";
import { supabaseReferralDb } from "@/lib/referral/supabase-db";
import { REFERRAL_INVITEE_STARS, REFERRAL_INVITER_STARS, WELCOME_BONUS_STARS } from "@/lib/constants";

export const dynamic = "force-dynamic";

const ROUTE = "/api/referral/me";
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  const { userId } = await getSession();
  if (!userId) {
    return NextResponse.json({ error: "Login required" }, { status: 401, headers: NO_STORE });
  }
  try {
    const db = supabaseReferralDb(getServiceSupabase());
    const code = await getOrCreateReferralCode(db, userId);
    const { invitedCount, starsEarned } = await db.inviterSummary(userId);
    return NextResponse.json(
      { code, invitedCount, starsEarned, inviteeStars: REFERRAL_INVITEE_STARS, inviterStars: REFERRAL_INVITER_STARS, welcomeStars: WELCOME_BONUS_STARS },
      { headers: NO_STORE },
    );
  } catch (err) {
    await logError(err, { route: ROUTE, userId });
    return NextResponse.json({ error: "referral_failed" }, { status: 500, headers: NO_STORE });
  }
}
