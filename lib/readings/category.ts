import { fortuneTypeFromTag } from "@/lib/fortune/types";

export type ReadingCategory = "consult" | "fortune" | "sim" | "relationship";

/** 보관함 종목 분류. 운세 리포트(타로맛 포함)는 emotion_tag(fortuneTypeFromTag) 최우선 → fortune('사주 운세'),
 *  타로·사주 대화는 consult('고민 상담' — 첫 탭과 같은 묶음, 운영자 12-13), 시뮬은 consultationType. */
export function readingCategory(r: {
  consultationType?: string | null;
  emotionTag?: string | null;
}): ReadingCategory {
  if (fortuneTypeFromTag(r.emotionTag ?? null)) return "fortune"; // 운세(타로맛 포함) 최우선
  if (r.consultationType === "tarot") return "consult";
  if (r.consultationType === "relationship_sim") return "sim";
  if (r.consultationType === "relationship") return "relationship";
  return "consult"; // 사주 대화(사주톡·옛 사주 상담)
}
