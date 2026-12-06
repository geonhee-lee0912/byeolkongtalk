// 카드 뜻 — data/seo/card-content.json 항목 하나가 /guide/tarot-cards/{slug} 페이지 하나.
import cardContent from "../../data/seo/card-content.json";
import { findBannedPhrases } from "../content/banned-phrases.ts";
import { getAllCardSlugs } from "./tarot-slugs.ts";

export type CardEntry = {
  intro: string;
  uprightLove: string;
  reversedLove: string;
  /** "같은 카드도 자리마다 달라" — 속마음·미래 등 자리별 읽기 */
  byPosition: string;
  advice: string;
  oneLiner: string;
};

export const CARD_CONTENT = cardContent as Record<string, CardEntry>;

/** 최소 글자 수(내용이 얇으면 검색에서 밀린다) — 계획 Task 14 */
const MIN: Record<Exclude<keyof CardEntry, "oneLiner">, number> = {
  intro: 150,
  uprightLove: 200,
  reversedLove: 200,
  byPosition: 120,
  advice: 80,
};
const ONE_LINER_MAX = 40;

export function validateCardEntry(slug: string, e: unknown): string[] {
  const errs: string[] = [];
  if (!getAllCardSlugs().includes(slug)) errs.push(`"${slug}" 는 없는 카드야`);
  const entry = (e ?? {}) as Partial<CardEntry>;
  for (const [field, min] of Object.entries(MIN) as [keyof typeof MIN, number][]) {
    const v = entry[field];
    if (typeof v !== "string" || v.length < min) errs.push(`${field} 는 ${min}자 이상이어야 해(지금 ${typeof v === "string" ? v.length : 0}자)`);
  }
  if (typeof entry.oneLiner !== "string" || !entry.oneLiner.trim()) errs.push("oneLiner 가 비었어");
  else if (entry.oneLiner.length > ONE_LINER_MAX) errs.push(`oneLiner 는 ${ONE_LINER_MAX}자 이하여야 해`);
  for (const field of ["intro", "uprightLove", "reversedLove", "byPosition", "advice", "oneLiner"] as const) {
    const v = entry[field];
    if (typeof v !== "string") continue;
    const hit = findBannedPhrases(v);
    if (hit.length) errs.push(`${field} 에 금지 표현: ${hit.join(", ")}`);
  }
  return errs;
}
