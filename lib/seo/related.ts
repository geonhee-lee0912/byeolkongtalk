// 고민 글 아래 "같이 보면 좋은 것" — 발행된 것만 고른다(빈 페이지로 보내지 않게).
import type { FortuneType } from "../fortune/types.ts";
import { TAG_SPREADS, SPREAD_INFO, type SpreadType } from "../tarot/spreads.ts";
import type { QuestionEntry } from "./questions.ts";
import { buildSpreadSlug } from "./spread-slugs.ts";
import { SLUG_TO_TAG } from "./tags.ts";
import { findCardBySlug } from "./tarot-slugs.ts";

export type RelatedLink = {
  href: string;
  label: string;
  kind: "question" | "spread" | "card" | "fortune" | "free" | "theme";
  /** 작은 보조 글씨(예: "사주", "무료") */
  sub?: string;
  /** kind=fortune 일 때 아이콘용 */
  fortuneType?: FortuneType;
  /** kind=card 일 때 카드 그림, kind=theme 일 때 고민 아이콘 — 서버에서 채운다(카드 표를 클라로 보내지 않게) */
  iconSrc?: string;
};

const GENERIC: SpreadType[] = ["one_card", "two_card", "three_card"];

export function relatedForQuestion(
  slug: string,
  entry: QuestionEntry,
  allQuestions: Record<string, QuestionEntry>,
  publishedCards: Record<string, unknown>,
  publishedSpreads: Record<string, unknown>,
): RelatedLink[] {
  const questions = Object.entries(allQuestions)
    .filter(([s, q]) => s !== slug && q.tag === entry.tag)
    .sort(([, a], [, b]) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 3)
    .map(([s, q]): RelatedLink => ({ href: `/guide/q/${s}`, label: q.title, kind: "question" }));

  const cards = (entry.cards ?? [])
    .filter((c) => c in publishedCards)
    .map((c): RelatedLink => ({
      href: `/guide/tarot-cards/${c}`,
      label: `${findCardBySlug(c)?.name_kr ?? c} 카드 뜻`,
      kind: "card",
    }));

  // 태그 전용 배열법 먼저 — 원·투·쓰리카드는 어느 고민에나 붙어서 덜 구체적이다
  const tag = SLUG_TO_TAG[entry.tag];
  const pool = tag ? TAG_SPREADS[tag] : [];
  const spreads = [...pool.filter((t) => !GENERIC.includes(t)), ...pool.filter((t) => GENERIC.includes(t))]
    .filter((t: SpreadType) => t in publishedSpreads)
    .slice(0, 2)
    .map((t): RelatedLink => ({
      href: `/guide/spreads/${buildSpreadSlug(t)}`,
      label: `${SPREAD_INFO[t].label} 보는 법`,
      kind: "spread",
    }));

  return [...questions, ...cards, ...spreads];
}
