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

// 기록에 남기는 출처 — 허용 목록 밖 값은 전부 동의 화면으로 본다
const REFUSE_SCREENS = ["consent_gate", "mypage"] as const;
type RefuseScreen = (typeof REFUSE_SCREENS)[number];

async function readScreen(request: NextRequest): Promise<RefuseScreen> {
  try {
    const body = (await request.json()) as { screen?: unknown } | null;
    const screen = body?.screen;
    return REFUSE_SCREENS.find((s) => s === screen) ?? "consent_gate";
  } catch {
    return "consent_gate";
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "csrf_blocked" }, { status: 403 });

  const { userId } = await getSession();
  if (!userId) return NextResponse.json({ error: "Login required" }, { status: 401 });

  const screen = await readScreen(request);
  const db = getServiceSupabase();
  const platform = parseAppUserAgent(request.headers.get("user-agent"))?.platform ?? "web";
  try {
    await recordConsents(db, userId, ["sensitive"], "refused", { screen, platform });
  } catch (err) {
    await logError(err, { route: ROUTE, userId });
    return NextResponse.json({ error: "refuse_failed" }, { status: 500 });
  }
  // 거부는 기록됐다(동의는 꺼졌다). 삭제만 실패하면 매일 도는 정리 크론이 다시 지운다(cleanup.ts (c)) — 화면엔 '곧 지울게'
  try {
    await deleteConversations(db, userId, "refused");
  } catch (err) {
    await logError(err, { route: ROUTE, userId, extra: { step: "delete_after_refuse" } });
    return NextResponse.json({ ok: true, deletePending: true });
  }
  return NextResponse.json({ ok: true });
}
