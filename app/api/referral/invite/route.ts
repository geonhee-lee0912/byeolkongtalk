// 초대 페이지용 — 로그인 없어도 됨. 동의 직후 새로고침이면 못 받은 지급을 다시 시도한다.
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getServiceSupabase } from "@/lib/supabase";
import { chargeStars } from "@/lib/stars";
import { logError } from "@/lib/logger";
import { getMissingConsents } from "@/lib/consent/gate";
import { inviteViewAfterConsent, referralCookieValue } from "@/lib/referral/referral";
import { supabaseReferralDb } from "@/lib/referral/supabase-db";
import { REFERRAL_INVITEE_STARS, REFERRAL_INVITER_STARS, WELCOME_BONUS_STARS, REFERRAL_MARKER_MAX_AGE_SEC } from "@/lib/constants";
import { REFERRAL_COOKIE } from "@/lib/referral/code";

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
      // 동의 조회가 던지면 '아직 안 끝남'으로 — 화면 전체를 500 으로 죽이지 않는다
      async (id) => {
        try {
          return (await getMissingConsents(supabase, id)).length === 0;
        } catch {
          return false;
        }
      },
      (err) => logError(err, { route: ROUTE, userId: userId ?? undefined, extra: { step: "referral_grant_retry" } }),
    );
    const res = NextResponse.json(
      { ...view, inviteeStars: REFERRAL_INVITEE_STARS, inviterStars: REFERRAL_INVITER_STARS, welcomeStars: WELCOME_BONUS_STARS },
      { headers: NO_STORE },
    );
    // 서버가 유일한 쓰는 쪽 — 클라이언트가 읽어야 하므로 httpOnly 아님(hasReferralMarker)
    const cookieCode = referralCookieValue(view, code ?? "");
    if (cookieCode) {
      res.cookies.set(REFERRAL_COOKIE, cookieCode, {
        path: "/",
        maxAge: REFERRAL_MARKER_MAX_AGE_SEC,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      });
    }
    return res;
  } catch (err) {
    await logError(err, { route: ROUTE, userId: userId ?? undefined });
    return NextResponse.json({ error: "referral_failed" }, { status: 500, headers: NO_STORE });
  }
}
