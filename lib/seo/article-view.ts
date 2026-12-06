// 가이드 잡지형 화면이 쓰는 모양 — 글 한 줄(썸네일·알약·질문 미리보기), 첫 화면 목록, 상품, Article 구조화 데이터.
// 설계: docs/superpowers/specs/2026-12-06-가이드-잡지형-화면-design.md
import type { FortuneType } from "../fortune/types.ts";
import { SPREAD_INFO, type SpreadType } from "../tarot/spreads.ts";
import { fortuneLinksForTag } from "./cross-links.ts";
import type { QuestionEntry } from "./questions.ts";
import { MINOR_ROOMS, ROOM_ORDER, roomHashtag, roomIcon } from "./rooms.ts";
import { buildSpreadSlug } from "./spread-slugs.ts";
import { TAG_HERO } from "./tag-hero.ts";

/** 분류 칩 색 묶음(운영자 12-06) — 연애 · 일과 돈 · 관계와 마음 · 배열법 · 특집(글에 따로 단 분류) */
export type Tone = "love" | "money" | "mind" | "spread" | "special";
export const TONE_LABEL: Record<Exclude<Tone, "spread">, string> = {
  love: "연애",
  money: "일·돈",
  mind: "관계·마음",
  special: "특집",
};
const ROOM_TONE: Record<string, Tone> = {
  reunion: "love",
  "new-love": "love",
  "relationship-cooling": "love",
  "contact-timing": "love",
  "his-mind": "love",
  some: "love",
  career: "money",
  money: "money",
  choice: "money",
  "work-people": "mind",
  "free-talk": "mind",
};

/** wide = 배경이 구워진 가로 그림(썸네일에선 잘라 채운다), 아니면 캐릭터·아이콘(통째로) */
export type Thumb = { src: string; wide: boolean };
export type ArticleItem = {
  href: string;
  title: string;
  badge: string;
  tone: Tone;
  preview: string;
  thumb?: Thumb;
  /** 올린 날(YYYY-MM-DD) — 글 줄만, 배열법 줄엔 없다 */
  date?: string;
};

type All = Record<string, QuestionEntry>;

/** 첫 화면 배열 부채·빈 목록 채우기에 쓰는 대표 배열 */
// 1·2·3·5·7장 예시(운영자 12-06) — 5·7장은 고민을 가리지 않는 배열로
export const HUB_SPREADS: SpreadType[] = ["one_card", "two_card", "three_card", "relationship_5", "potential_7"];
// 첫 화면은 최신 5편 — 나머지는 전체 글 게시판(/guide/articles)
const HUB_LIST_MAX = 5;
const HUB_LIST_MIN = 4;

const newest = (all: All) => Object.entries(all).sort(([, a], [, b]) => b.publishedAt.localeCompare(a.publishedAt));

export function articleThumb(e: QuestionEntry): Thumb {
  if (e.image) return { src: e.image, wide: false };
  const hero = TAG_HERO[e.tag];
  if (hero) return { src: hero.src, wide: Boolean(hero.bg) };
  return { src: roomIcon(e.tag) ?? "/byeolkong-head.png", wide: false };
}

export function articleBadge(e: QuestionEntry): string {
  return e.badge ?? roomHashtag(e.tag) ?? "고민";
}

export function articleTone(e: QuestionEntry): Tone {
  return e.badge ? "special" : (ROOM_TONE[e.tag] ?? "mind");
}

export function articleProducts(e: QuestionEntry): FortuneType[] {
  return e.products ?? fortuneLinksForTag(e.tag).flatMap((l) => (l.fortuneType ? [l.fortuneType] : []));
}

export function articleItem(slug: string, e: QuestionEntry): ArticleItem {
  return { href: `/guide/q/${slug}`, title: e.title, badge: articleBadge(e), tone: articleTone(e), preview: e.opener, thumb: articleThumb(e), date: e.publishedAt };
}

function spreadItem(t: SpreadType): ArticleItem {
  const info = SPREAD_INFO[t];
  return {
    href: `/guide/spreads/${buildSpreadSlug(t)}`,
    title: `${info.label} 보는 법`,
    badge: "배열법",
    tone: "spread",
    preview: info.tagline,
  };
}

/** 첫 화면: 맨 위 글(기한 남은 글 → 없으면 최신) + 나머지 최신 10편, 4줄이 안 되면 배열법으로 채운다 */
export function hubFeed(
  all: All,
  spreadsPublished: Record<string, unknown>,
  today: string,
): { featured: ArticleItem | null; list: ArticleItem[] } {
  const sorted = newest(all);
  const top = sorted.find(([, e]) => e.featuredUntil !== undefined && e.featuredUntil >= today) ?? sorted[0];
  const featured = top ? articleItem(top[0], top[1]) : null;
  const list = sorted
    .filter(([slug]) => slug !== top?.[0])
    .slice(0, HUB_LIST_MAX)
    .map(([slug, e]) => articleItem(slug, e));
  for (const t of HUB_SPREADS) {
    if (list.length >= HUB_LIST_MIN) break;
    if (t in spreadsPublished) list.push(spreadItem(t));
  }
  return { featured, list };
}

/** 전체 글 게시판 — 글만(배열법 없이) 최신순 */
export function boardArticles(all: All): ArticleItem[] {
  return newest(all).map(([slug, e]) => articleItem(slug, e));
}

/** 방 페이지·글 끝 '이 고민의 다른 글' — 그 방 글 최신순, 자기 글은 뺀다 */
export function roomArticles(room: string, all: All, exceptSlug?: string): ArticleItem[] {
  return newest(all)
    .filter(([slug, e]) => e.tag === room && slug !== exceptSlug)
    .map(([slug, e]) => articleItem(slug, e));
}

/** 첫 화면 고민 알약 줄 — 방 순서대로, 본문 있는 방만 */
export function roomPills(themes: Record<string, { title: string }>): { slug: string; label: string; iconSrc?: string }[] {
  return [...ROOM_ORDER, ...MINOR_ROOMS]
    .filter((slug) => slug in themes)
    .map((slug) => ({
      slug,
      label: themes[slug].title.split("—")[0].trim().replace(/\s*타로$/, ""),
      iconSrc: roomIcon(slug),
    }));
}

/** Article JSON-LD — `<` 를 이스케이프해 본문이 <script> 블록을 끝내지 못하게 한다 */
export function buildArticleJsonLd(slug: string, e: QuestionEntry, baseUrl: string): string {
  const org = { "@type": "Organization", name: "별콩톡" };
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Article",
    headline: e.title,
    description: e.description,
    datePublished: e.publishedAt,
    image: `${baseUrl}${articleThumb(e).src}`,
    mainEntityOfPage: `${baseUrl}/guide/q/${slug}`,
    author: org,
    publisher: org,
  }).replace(/</g, "\\u003c");
}
