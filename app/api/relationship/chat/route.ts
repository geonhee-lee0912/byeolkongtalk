// app/api/relationship/chat/route.ts — "우리 사이" 상담 채팅. 2026-11-21 서비스 종료.
// 스레드·판정·카드뽑기·궁합 본문과 별콩이 페르소나는 지웠다(2026-11-29, git 기록에 있다).
// 옛 탭·직접 호출에는 410 만 돌려준다 — lib/relationship/closed.test.ts 가 잠근다.
import { serviceClosedResponse } from "@/lib/relationship/closed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  return serviceClosedResponse();
}
