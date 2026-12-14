// timing-route.test.ts 전용 가짜 — 세션·DB·별·로거는 타로 보조 카드 경합 테스트의 가짜를 그대로 쓰고(DB 호출마다 gate 로 순서를 정한다),
// 동의·사주톡 스위치만 여기서 더한다.
export * from "../../tarot/clarifier-race.fakes.ts";
import { NextResponse } from "next/server";

export const flags = { open: true };

export async function requireConsent(_userId: string | null): Promise<null> {
  return null;
}

export function sajuTalkClosedResponse(): NextResponse | null {
  if (flags.open) return null;
  return NextResponse.json({ error: "사주톡은 곧 열려", code: "SERVICE_CLOSED" }, { status: 410 });
}
