// 초대 페이지용 — 로그인 없어도 됨. 동의 직후 새로고침이면 못 받은 지급을 다시 시도한다.
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getServiceSupabase } from "@/lib/supabase";
import { chargeStars } from "@/lib/stars";
import { logError } from "@/lib/logger";
import { getMissingConsents } from "@/lib/consent/gate";
import { inviteViewAfterConsent } from "@/lib/referral/referral";
import { supabaseReferralDb } from "@/lib/referral/supabase-db";
import { REFERRAL_INVITEE_STARS, WELCOME_BONUS_STARS } from "@/lib/constants";

export const dynamic = "force-dynamic";

const ROUTE = "/api/referral/invite";
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const { userId } = await getSession();
  try {
    const code = new URL(request.url).searchParams.get("code");
    const supabase = getServiceSupabase();
    const db = supabaseReferralDb(supabase);
    const view = await inviteViewAfterConsent(
      db,
      chargeStars,
      code ?? "",
      userId,
      async (id) => (await getMissingConsents(supabase, id)).length === 0,
      (err) => logError(err, { route: ROUTE, userId: userId ?? undefined, extra: { step: "referral_grant_retry" } }),
    );
    return NextResponse.json(
      { ...view, inviteeStars: REFERRAL_INVITEE_STARS, welcomeStars: WELCOME_BONUS_STARS },
      { headers: NO_STORE },
    );
  } catch (err) {
    logError(err, { route: ROUTE, userId: userId ?? undefined });
    return NextResponse.json({ error: "referral_failed" }, { status: 500, headers: NO_STORE });
  }
}
