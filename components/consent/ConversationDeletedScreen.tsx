// 동의 거부·정리로 대화를 지운 상담을 열었을 때 — 결과·이어하기 대신 이 한 줄만(GET /api/readings/[id] 410)
import Link from "next/link";
import { CONVERSATION_DELETED_TEXT } from "@/lib/consent/client";

export default function ConversationDeletedScreen() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-5 text-center">
      <p className="text-14 text-text-light mb-4">{CONVERSATION_DELETED_TEXT}</p>
      <Link href="/readings" className="btn btn-primary btn-md">
        보관함으로
      </Link>
    </main>
  );
}
