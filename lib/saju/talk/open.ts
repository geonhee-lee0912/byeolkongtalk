// 사주톡 여는 스위치 — 옛 사주 상담 스위치(lib/saju/closed.ts SAJU_CONSULT_CLOSED)와 따로다.
// 닫힌 채 올라가고, 열기는 Task 11 이 한다. open 인자는 테스트가 스위치를 켜 보려고 둔 것(기본은 상수).
import { NextResponse } from "next/server";

export const SAJU_TALK_OPEN = false;

/** 닫혀 있으면 410, 열려 있으면 null */
export function sajuTalkClosedResponse(open: boolean = SAJU_TALK_OPEN): NextResponse | null {
  if (open) return null;
  return NextResponse.json({ error: "사주톡은 곧 열려", code: "SERVICE_CLOSED" }, { status: 410 });
}
