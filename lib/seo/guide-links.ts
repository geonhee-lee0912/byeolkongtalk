// 배열법 페이지·가이드 첫 화면·오늘의 카드에서 다음 글로 잇는 칸 — 발행된 것만 고른다(빈 페이지로 보내지 않게).
import { TAG_SPREADS, SPREAD_INFO, type SpreadType } from "../tarot/spreads.ts";
import { DAILY_CARD_LINK, fortuneLinksForTag } from "./cross-links.ts";
import type { QuestionEntry } from "./questions.ts";
import type { RelatedLink } from "./related.ts";
import { MINOR_ROOMS, ROOM_ORDER, roomIcon, roomSpreads } from "./rooms.ts";
import { SPREAD_TAG, buildSpreadSlug } from "./spread-slugs.ts";
import { SLUG_TO_TAG } from "./tags.ts";

type Themes = Record<string, { title: string }>;
const GENERIC: SpreadType[] = ["one_card", "two_card", "three_card"];

const newest = (all: Record<string, QuestionEntry>) =>
  Object.entries(all).sort(([, a], [, b]) => b.publishedAt.localeCompare(a.publishedAt));
const questionLink = ([slug, q]: [string, QuestionEntry]): RelatedLink => ({ href: `/guide/q/${slug}`, label: q.title, kind: "question" });
const tagSlugOf = (tag: string) => Object.keys(SLUG_TO_TAG).find((s) => SLUG_TO_TAG[s] === tag);

/** 테마 제목 "재회 타로 — 다시 이어질 흐름" → 앞(이름)·뒤(설명) */
function splitTitle(title: string): [string, string] {
  const [head, ...rest] = title.split("—");
  return [head.trim(), rest.join("—").trim()];
}

function themeLink(slug: string, themes: Themes): RelatedLink | null {
  const t = themes[slug];
  if (!t) return null;
  return {
    href: `/guide/themes/${slug}`,
    label: splitTitle(t.title)[0],
    kind: "theme",
    sub: "고민",
    iconSrc: roomIcon(slug),
  };
}

/** 이 배열을 쓰는 고민의 글, 최신 3 */
export function questionsForSpread(type: SpreadType, all: Record<string, QuestionEntry>): RelatedLink[] {
  return newest(all)
    .filter(([, q]) => roomSpreads(q.tag).includes(type))
    .slice(0, 3)
    .map(questionLink);
}

/** 배열법 2×2 = 고민 테마 · 같은 고민의 다른 배열(전용 먼저) · 사주 · 오늘의 카드 */
export function nextForSpread(type: SpreadType, themes: Themes, publishedSpreads: Record<string, unknown>): RelatedLink[] {
  const tag = SPREAD_TAG[type];
  const tagSlug = tagSlugOf(tag) ?? "free-talk";
  const pool = TAG_SPREADS[tag] ?? [];
  const sibling = [...pool.filter((t) => !GENERIC.includes(t)), ...pool.filter((t) => GENERIC.includes(t))]
    .find((t) => t !== type && t in publishedSpreads);
  const spread: RelatedLink | null = sibling
    ? { href: `/guide/spreads/${buildSpreadSlug(sibling)}`, label: `${SPREAD_INFO[sibling].label} 보는 법`, kind: "spread" }
    : null;
  return [themeLink(tagSlug, themes), spread, fortuneLinksForTag(tagSlug)[0] ?? null, DAILY_CARD_LINK].filter(
    (l): l is RelatedLink => l !== null,
  );
}

export type HubGroup = {
  slug: string;
  title: string;
  sub: string;
  iconSrc?: string;
  /** 최신 3편 */
  questions: RelatedLink[];
  /** 3편 밖에 남은 글 수 — 방 페이지로 '더 보기' */
  moreCount: number;
};
export type HubChip = { slug: string; title: string; iconSrc?: string };

const HUB_PER_ROOM = 3;

/** 그 방 글 전부, 최신순 — 방(테마) 페이지 목록 */
export function questionsForRoom(slug: string, all: Record<string, QuestionEntry>): RelatedLink[] {
  return newest(all).filter(([, q]) => q.tag === slug).map(questionLink);
}

/** 첫 화면 '고민별로 보기' — 큰 카드는 ROOM_ORDER 순서(본문 있는 방만), 글 적은 방은 칩으로 */
export function buildHubGroups(themes: Themes, all: Record<string, QuestionEntry>): { main: HubGroup[]; minor: HubChip[] } {
  const main = ROOM_ORDER.filter((slug) => slug in themes).map((slug): HubGroup => {
    const [title, sub] = splitTitle(themes[slug].title);
    const qs = questionsForRoom(slug, all);
    return {
      slug,
      title,
      sub,
      iconSrc: roomIcon(slug),
      questions: qs.slice(0, HUB_PER_ROOM),
      moreCount: Math.max(0, qs.length - HUB_PER_ROOM),
    };
  });
  const minor = MINOR_ROOMS.filter((slug) => slug in themes).map((slug) => ({
    slug,
    title: splitTitle(themes[slug].title)[0],
    iconSrc: roomIcon(slug),
  }));
  return { main, minor };
}

/** '지금 많이 찾는' — featuredUntil 이 오늘(YYYY-MM-DD) 이후인 글, 최신순 */
export function featuredQuestions(all: Record<string, QuestionEntry>, today: string): RelatedLink[] {
  return newest(all)
    .filter(([, q]) => q.featuredUntil !== undefined && q.featuredUntil >= today)
    .map(questionLink);
}

/** 오늘의 카드 2×2 — 최신 고민 글 2, 모자라면 방 순서대로 4칸까지 */
export function nextForDailyCard(all: Record<string, QuestionEntry>, themes: Themes): RelatedLink[] {
  const out = newest(all).slice(0, 2).map(questionLink);
  for (const slug of ROOM_ORDER) {
    if (out.length >= 4) break;
    const l = themeLink(slug, themes);
    if (l) out.push(l);
  }
  return out;
}
