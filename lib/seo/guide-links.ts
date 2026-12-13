// 배열법 페이지·가이드 첫 화면·오늘의 카드에서 다음 글로 잇는 칸 — 발행된 것만 고른다(빈 페이지로 보내지 않게).
import { TAG_SPREADS, SPREAD_INFO, type SpreadType } from "../tarot/spreads.ts";
import { articleItem, roomLabel, type ArticleItem } from "./article-view.ts";
import { DAILY_CARD_LINK, fortuneLinksForTag } from "./cross-links.ts";
import type { QuestionEntry } from "./questions.ts";
import type { RelatedLink } from "./related.ts";
import { ROOM_ORDER, roomIcon, roomSpreads } from "./rooms.ts";
import { SPREAD_TAG, buildSpreadSlug } from "./spread-slugs.ts";
import { SLUG_TO_TAG } from "./tags.ts";

type Themes = Record<string, { title: string }>;
const GENERIC: SpreadType[] = ["one_card", "two_card", "three_card"];

const newest = (all: Record<string, QuestionEntry>) =>
  Object.entries(all).sort(([, a], [, b]) => b.publishedAt.localeCompare(a.publishedAt));
// 글 칸은 글 상세의 같이 보기와 같이 방 그림·방 이름(운영자 12-06)
const questionLink = ([slug, q]: [string, QuestionEntry]): RelatedLink => ({
  href: `/guide/q/${slug}`,
  label: q.title,
  kind: "question",
  sub: roomLabel(q.tag),
  iconSrc: roomIcon(q.tag),
});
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
    iconSrc: roomIcon(slug),
  };
}

/** 이 배열을 쓰는 고민의 글, 최신 3 — 글 목록(ArticleList) 모양으로 그린다 */
export function questionsForSpread(type: SpreadType, all: Record<string, QuestionEntry>): ArticleItem[] {
  return newest(all)
    .filter(([, q]) => roomSpreads(q.tag).includes(type))
    .slice(0, 3)
    .map(([slug, q]) => articleItem(slug, q));
}

/** 배열법 페이지 끝 상담 버튼 문구 — 그 고민의 배열 고르기(TAG_SPREADS)에 없는 배열이면 "이 배열로" 약속을 못 지키니 일반 문구 */
export function spreadCtaCopy(type: SpreadType): { label: string; sub: string } {
  const offered = (TAG_SPREADS[SPREAD_TAG[type]] ?? []).includes(type);
  return offered
    ? { label: "이 스프레드로 상담 받기", sub: "별콩이가 이 배열로 같이 봐 줄게" }
    : { label: "고민 털어놓기", sub: "별콩이가 고민에 맞는 배열로 같이 봐 줄게" };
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
