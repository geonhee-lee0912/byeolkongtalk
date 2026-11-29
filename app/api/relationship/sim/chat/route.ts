// app/api/relationship/sim/chat/route.ts — 연애 시뮬 대화(인형·별콩이 노트·디브리핑·답변 추천). 2026-11-21 서비스 종료.
// 본문과 인형·별콩이 시뮬 페르소나는 지웠다(2026-11-29, git 기록에 있다).
// 옛 탭·직접 호출에는 410 만 돌려준다 — lib/relationship/closed.test.ts 가 잠근다.
import { serviceClosedResponse } from "@/lib/relationship/closed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  return serviceClosedResponse();
}
