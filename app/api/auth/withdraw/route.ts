// 회원 탈퇴 — CSRF 확인 + 세션 + 쿠키 정리. 연결 끊기·데이터 삭제 본체는 lib/auth/withdraw-user.ts.
// 🔴 표별 삭제를 여기 더하지 말 것(users 삭제 한 문장 + FK 가 전부) — 이유는 withdraw-user.ts 머리말.

import { NextRequest, NextResponse } from "next/server";
import { getSession, clearAllCookies } from "@/lib/session";
import { withdrawUser, defaultWithdrawDeps } from "@/lib/auth/withdraw-user";

const ROUTE = "/api/auth/withdraw";

export async function POST(request: NextRequest) {
  // CSRF: Origin/Referer 가 우리 도메인인지 확인
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const allowedOrigin = new URL(baseUrl).origin;
  const originOk = origin === allowedOrigin;
  const refererOk = referer ? referer.startsWith(allowedOrigin) : false;
  if (!originOk && !refererOk) {
    return NextResponse.json({ error: "csrf_blocked" }, { status: 403 });
  }

  const { userId } = await getSession();
  if (!userId) {
    return NextResponse.json({ error: "Login required" }, { status: 401 });
  }

  // 어디서 탈퇴했는지 — 동의 화면 '가입 취소'만 본문에 from 을 싣는다. 본문 없음·모르는 값은 마이페이지로 본다
  // (consent_cleanup 은 크론 몫이라 요청으로는 못 쓴다).
  const body = (await request.json().catch(() => null)) as { from?: unknown } | null;
  const source = body?.from === "consent_gate" ? "consent_gate" : "mypage";

  const result = await withdrawUser(userId, defaultWithdrawDeps(), { route: ROUTE, source });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const res = NextResponse.json({ success: true });
  clearAllCookies(res);
  return res;
}
