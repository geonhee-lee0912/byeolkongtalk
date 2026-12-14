// Vercel Cron (매일 04:10 KST, vercel.json) — 개인정보처리방침의 보유 기간이 지난 것을 파기한다(운영자 결정 애플-4-1A).
// 조건·삭제는 DB 함수 purge_expired_records(20261122000000)가 한다.
// 🔴 되돌릴 수 없다 — env RETENTION_PURGE 가 정확히 "on" 일 때만 지우고, 그 밖엔 세기만 한다.
//    운영에서 켜는 것이 '첫 삭제' 승인이다(운영자가 건수를 보고 Vercel 에서).
// Vercel 이 `Authorization: Bearer ${CRON_SECRET}` 를 붙여 부른다. 시크릿이 없으면 무조건 거부.
// Vercel Cron 은 production 배포에서만 돈다 — dev 는 손으로 호출한다.
// 파기 뒤 미동의 회원 정리(lib/consent/cleanup.ts)도 돈다 — env CONSENT_CLEANUP_ENABLED 가 정확히 "1" 일 때만 지우고, 그 밖엔 세기만 한다.
//    단, 회원이 동의를 껐는데 대화 삭제가 실패한 채 남은 경우의 재삭제((c))는 스위치와 상관없이 한다.
import { NextRequest, NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { logError, logInfo, logWarn } from "@/lib/logger";
import { cleanupUnconsented, type CleanupResult } from "@/lib/consent/cleanup";
import { deleteConversations } from "@/lib/consent/conversations";
import { hasPaymentHistory } from "@/lib/consent/payments";
import { defaultWithdrawDeps, withdrawUser } from "@/lib/auth/withdraw-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ROUTE = "/api/cron/retention-purge";

// executed + 대상별 건수. 칸은 DB 함수가 정한다(보유 기간을 더하면 칸이 는다 — 여기는 안 고쳐도 된다)
type PurgeResult = { executed: boolean } & Record<string, number | boolean>;

export async function GET(req: NextRequest) {
  const startedAt = Date.now(); // 미동의 정리의 시간 예산은 요청 시작부터 잰다(maxDuration 60초)
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const mode = process.env.RETENTION_PURGE;
  // 빈칸·대문자가 섞이면 켠 줄 알고 매일 세기만 한다(/api/health 는 '있다'로 보인다)
  if (mode && mode !== "on") await logWarn('RETENTION_PURGE is set but not "on" — count only', { route: ROUTE });

  const db = getServiceSupabase();
  const { data, error } = await db.rpc("purge_expired_records", {
    p_execute: mode === "on",
  });
  if (error) {
    await logError(error, { route: ROUTE });
    return NextResponse.json({ error: "purge_failed" }, { status: 500 });
  }

  const r = data as PurgeResult;
  // 파기 기록(건수만) — 세기만 한 날과 0건인 날은 남기지 않는다
  if (r.executed && Object.values(r).some((n) => typeof n === "number" && n > 0)) {
    await logInfo("retention purge done", { route: ROUTE, extra: r });
  }

  const cleanupFlag = process.env.CONSENT_CLEANUP_ENABLED;
  if (cleanupFlag && cleanupFlag !== "1") {
    await logWarn('CONSENT_CLEANUP_ENABLED is set but not "1" — count only', { route: ROUTE });
  }
  let consentCleanup: CleanupResult;
  try {
    const withdrawDeps = defaultWithdrawDeps();
    consentCleanup = await cleanupUnconsented(
      {
        db,
        enabled: cleanupFlag === "1",
        withdrawUser: (userId) => withdrawUser(userId, withdrawDeps, { route: ROUTE, source: "consent_cleanup" }),
        deleteConversations,
        hasPaymentHistory,
        clock: Date.now,
        startedAt,
        logError: (err, ctx) => logError(err, { route: ROUTE, ...ctx }),
      },
      new Date(),
    );
  } catch (err) {
    await logError(err, { route: ROUTE });
    return NextResponse.json({ error: "consent_cleanup_failed", ...r }, { status: 500 });
  }
  // 정리 기록(건수만) — 지운 것이 있는 날만
  if (consentCleanup.withdrawn + consentCleanup.conversationsCleared + consentCleanup.refusalRetried > 0) {
    await logInfo("consent cleanup done", { route: ROUTE, extra: consentCleanup });
  }
  return NextResponse.json({ ...r, consentCleanup });
}
