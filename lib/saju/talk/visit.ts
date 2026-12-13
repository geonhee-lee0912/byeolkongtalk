import { kstYearMonth } from "../../fortune/yearly.ts";
import { extractClosingLine } from "../closing.ts";
import { concernFromTag, type SajuTalkConcern } from "./types.ts";

/** 같은 사람·같은 프로필의 이전 사주 상담(fortune: 제외, 대화를 지운 상담 제외, 최신순) — 조회는 시작 라우트가 한다 */
export interface PrevSajuReading {
  id: string;
  emotion_tag: string | null;
  created_at: string;
  /** saju_data->partner->>profileId — '그 사람이랑 나'에서 상대가 같은지 본다(null = 상대 생일 모름) */
  partner_profile_id?: string | null;
}

/** saju_data.talk.visit 에 저장되는 차례 — 참조만 담는다.
 *  지난 고민 글·마무리 한 줄은 동의 철회 삭제(lib/consent/conversations)가 saju_data 를 보지 않아 남게 되므로 여기 넣지 않는다.
 *  채팅 라우트가 prevReadingId 로 그때그때 읽는다(visitForPrompt). */
export interface SajuTalkVisit {
  kind: "first" | "same" | "other";
  subjectIsSelf: boolean;
  /** kind "same" 일 때만 */
  prevReadingId?: string;
  sameMonth: boolean;
}

/** 프롬프트에 넣는 차례 — 채팅 때 지난 상담에서 읽은 두 줄을 얹는다 */
export interface SajuTalkPromptVisit extends SajuTalkVisit {
  prevQuestion?: string;
  prevClosing?: string | null;
}

export function resolveSajuTalkVisit(
  prev: PrevSajuReading[],
  concern: SajuTalkConcern,
  now: Date,
  subjectIsSelf: boolean,
  /** '그 사람이랑 나'의 이번 상대(null = 생일 모름) — 상대가 다르면 같은 고민으로 잇지 않는다 */
  partnerProfileId: string | null = null,
): SajuTalkVisit {
  if (prev.length === 0) return { kind: "first", subjectIsSelf, sameMonth: false };
  // 옛 7월 상담(talk 태그 아님)은 concernFromTag 가 null → 다른 고민으로 센다
  const match = prev.find(
    (p) =>
      concernFromTag(p.emotion_tag) === concern &&
      (concern !== "partner" || (p.partner_profile_id ?? null) === partnerProfileId),
  );
  if (!match) return { kind: "other", subjectIsSelf, sameMonth: false };
  const a = kstYearMonth(new Date(match.created_at));
  const b = kstYearMonth(now);
  return {
    kind: "same",
    subjectIsSelf,
    prevReadingId: match.id,
    sameMonth: a.year === b.year && a.month === b.month,
  };
}

/**
 * 저장된 차례 + 채팅 때 읽은 지난 상담(같은 회원 것만 — 조회는 라우트) → 프롬프트용 차례.
 * - 지난 상담이 없거나 고민 글이 지워졌으면(동의 철회) "지난번엔 ~" 을 말할 거리가 없어 다른 고민으로 내린다.
 * - 지난 상담에 위기 신호가 있었으면 마무리 한 줄은 넣지 않는다.
 * - 옛 행에 남은 prevQuestion·prevClosing 은 쓰지 않는다(필드를 골라 담는다).
 */
export function visitForPrompt(
  stored: SajuTalkVisit,
  prev: { question: string | null; has_sensitive: boolean | null } | null,
  prevMessages: { role: "user" | "assistant"; content: string }[],
): SajuTalkPromptVisit {
  const base: SajuTalkVisit = { kind: stored.kind, subjectIsSelf: stored.subjectIsSelf, sameMonth: stored.sameMonth };
  if (stored.kind !== "same") return base;
  const question = prev?.question?.trim();
  if (!prev || !question) return { kind: "other", subjectIsSelf: stored.subjectIsSelf, sameMonth: false };
  return {
    ...base,
    prevReadingId: stored.prevReadingId,
    prevQuestion: question,
    prevClosing: prev.has_sensitive ? null : extractClosingLine(prevMessages),
  };
}
