// AI 를 부르거나 별을 쓰는 API 의 동의 게이트. 로그인 회원이 현재 필수 동의를 안 했으면 403.
// 게스트(userId 없음)는 여기서 막지 않는다 — 동의 기록이 있을 수 없고, 게스트 규칙은 각 라우트가 이미 갖고 있다.
// 조회가 실패하면 막는다(503): 동의를 확인 못 한 채 AI 를 부르거나 별을 쓰면 안 된다.
import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { logError } from "@/lib/logger";
import { getMissingConsents } from "./gate";

export async function requireConsent(userId: string | null): Promise<NextResponse | null> {
  if (!userId) return null;
  try {
    const missing = await getMissingConsents(getServiceSupabase(), userId);
    if (missing.length > 0) return NextResponse.json({ error: "consent_required", missing }, { status: 403 });
    return null;
  } catch (err) {
    await logError(err, { route: "consent/require", userId });
    return NextResponse.json({ error: "consent_check_failed" }, { status: 503 });
  }
}
