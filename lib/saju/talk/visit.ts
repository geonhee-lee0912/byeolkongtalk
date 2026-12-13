import { kstYearMonth } from "../../fortune/yearly.ts";
import { concernFromTag, type SajuTalkConcern } from "./types.ts";

/** 같은 사람·같은 프로필의 이전 사주 상담(fortune: 제외, 최신순) — 조회는 시작 라우트가 한다 */
export interface PrevSajuReading {
  id: string;
  emotion_tag: string | null;
  question: string;
  created_at: string;
}

export interface SajuTalkVisit {
  kind: "first" | "same" | "other";
  subjectIsSelf: boolean;
  prevReadingId?: string;
  prevQuestion?: string;
  /** 라우트가 kind "same" 일 때만 채운다 */
  prevClosing?: string | null;
  sameMonth: boolean;
}

export function resolveSajuTalkVisit(
  prev: PrevSajuReading[],
  concern: SajuTalkConcern,
  now: Date,
  subjectIsSelf: boolean,
): SajuTalkVisit {
  if (prev.length === 0) return { kind: "first", subjectIsSelf, sameMonth: false };
  // 옛 7월 상담(talk 태그 아님)은 concernFromTag 가 null → 다른 고민으로 센다
  const match = prev.find((p) => concernFromTag(p.emotion_tag) === concern);
  if (!match) return { kind: "other", subjectIsSelf, sameMonth: false };
  const a = kstYearMonth(new Date(match.created_at));
  const b = kstYearMonth(now);
  return {
    kind: "same",
    subjectIsSelf,
    prevReadingId: match.id,
    prevQuestion: match.question,
    sameMonth: a.year === b.year && a.month === b.month,
  };
}
