// 민감정보 동의 거부 확정 — refused 기록 + 그 회원 대화 삭제.
import { NextRequest, NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { getSession } from "@/lib/session";
import { logError } from "@/lib/logger";
import { recordConsents } from "@/lib/consent/gate";
import { deleteConversations } from "@/lib/consent/conversations";
import { isSameOriginRequest } from "@/lib/consent/csrf";
import { parseAppUserAgent } from "@/lib/app-bridge/protocol";

const ROUTE = "/api/consent/refuse";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "csrf_blocked" }, { status: 403 });

  const { userId } = await getSession();
  if (!userId) return NextResponse.json({ error: "Login required" }, { status: 401 });

  const db = getServiceSupabase();
  const platform = parseAppUserAgent(request.headers.get("user-agent"))?.platform ?? "web";
  try {
    await recordConsents(db, userId, ["sensitive"], "refused", { screen: "consent_gate", platform });
    await deleteConversations(db, userId, "refused");
  } catch (err) {
    await logError(err, { route: ROUTE, userId });
    return NextResponse.json({ error: "refuse_failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
