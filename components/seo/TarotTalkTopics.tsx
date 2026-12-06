"use client";

import { useRouter } from "next/navigation";
import TopicGrid from "@/components/home/TopicGrid";
import { beginConsultation } from "@/lib/consultation-entry";
import { trackUiEvent } from "@/lib/analytics/ui-events";

/** 타로톡 소개의 고민 버튼 — 첫 화면과 같은 버튼, 누르면 첫 화면과 같은 길(로그인 → 고민 적기)로 간다(운영자 12-06) */
export default function TarotTalkTopics() {
  const router = useRouter();
  return (
    <TopicGrid
      onSelect={(tag) => {
        trackUiEvent("guide_ask_clicked", { meta: { surface: "topic", page: "tarot-talk", tag } });
        router.push(beginConsultation(tag));
      }}
    />
  );
}
