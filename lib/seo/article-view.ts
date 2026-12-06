// 가이드 잡지형 화면이 쓰는 모양 — 글 한 줄(썸네일·알약·질문 미리보기), 첫 화면 목록, 상품, Article 구조화 데이터.
// 설계: docs/superpowers/specs/2026-12-06-가이드-잡지형-화면-design.md
import tagContent from "../../data/seo/tag-content.json";
import type { FortuneType } from "../fortune/types.ts";
import type { SpreadType } from "../tarot/spreads.ts";
import { fortuneLinksForTag } from "./cross-links.ts";
import type { QuestionEntry } from "./questions.ts";
import type { RelatedLink } from "./related.ts";
import { roomHashtag, roomIcon } from "./rooms.ts";
import { TAG_HERO } from "./tag-hero.ts";

/** 분류 칩 색 묶음(운영자 12-06) — 연애 · 일과 돈 · 관계와 마음. 칩 글자는 방 이름, 색은 방이 속한 묶음(섞은 안) */
export type Tone = "love" | "money" | "mind";
/** 분류 칩 색 — 목록 칩·글 머리 알약 공용. 글자 대비는 app/globals.css 의 tone 토큰 주석 참고 */
export const TONE_CHIP: Record<Tone, string> = {
  love: "bg-tone-love text-tone-love-text",
  money: "bg-gold-wash text-tone-money-text",
  mind: "bg-tone-mind text-tone-mind-text",
};
/** 글 머리 표시 글자 색 — 배경 없는 점 + 색 글자(운영자 12-06 C안). 색은 TONE_CHIP 과 같은 묶음 */
export const TONE_TEXT: Record<Tone, string> = {
  love: "text-tone-love-text",
  money: "text-tone-money-text",
  mind: "text-tone-mind-text",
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
  /** 글 머리·맨 위 글 알약 — 글에 단 특집 이름이 있으면 그것 */
  badge: string;
  /** 목록 칩 글자 = 방 이름(고민별로 보기 칸과 같은 말) */
  room: string;
  tone: Tone;
  preview: string;
  thumb?: Thumb;
  /** 올린 날(YYYY-MM-DD) */
  date?: string;
};

type All = Record<string, QuestionEntry>;

/** 첫 화면 '배열법으로 보기' 대표 배열 */
// 1·2·3·5·7장 예시(운영자 12-06) — 5·7장은 고민을 가리지 않는 배열로
export const HUB_SPREADS: SpreadType[] = ["one_card", "two_card", "three_card", "relationship_5", "potential_7"];
// 첫 화면은 최신 5편 — 나머지는 전체 글 게시판(/guide/articles)
const HUB_LIST_MAX = 5;

const newest = (all: All) => Object.entries(all).sort(([, a], [, b]) => b.publishedAt.localeCompare(a.publishedAt));

export function articleThumb(e: QuestionEntry): Thumb {
  if (e.image) return { src: e.image, wide: false };
  const hero = TAG_HERO[e.tag];
  if (hero) return { src: hero.src, wide: Boolean(hero.bg) };
  return { src: roomIcon(e.tag) ?? "/byeolkong-head.png", wide: false };
}

export function articleBadge(e: QuestionEntry): string {
  return e.badge ?? roomLabel(e.tag);
}

export function articleTone(e: QuestionEntry): Tone {
  return ROOM_TONE[e.tag] ?? "mind";
}

const THEMES = tagContent as Record<string, { title: string }>;
/** 방 제목 → 짧은 이름: '이별·재회 타로 — …' → '이별·재회' */
const shortRoomTitle = (title: string) => title.split("—")[0].trim().replace(/\s*타로$/, "");

/** 방 이름 — 고민별로 보기 칸·목록 칩·게시판 거르기에 같은 말로 쓴다 */
export function roomLabel(slug: string): string {
  const t = THEMES[slug]?.title;
  return t ? shortRoomTitle(t) : (roomHashtag(slug) ?? "고민");
}

export function articleProducts(e: QuestionEntry): FortuneType[] {
  return e.products ?? fortuneLinksForTag(e.tag).flatMap((l) => (l.fortuneType ? [l.fortuneType] : []));
}

/** 글 끝 '같이 보면 좋은 것'의 글 칸 — 자기 글과 같은 방 글(위 '이 고민의 다른 글'이 맡는다)은 빼고 최신순(운영자 12-06) */
export function nextArticles(slug: string, all: All, n = 2): RelatedLink[] {
  const room = all[slug]?.tag;
  return newest(all)
    .filter(([s, e]) => s !== slug && e.tag !== room)
    .slice(0, n)
    .map(([s, e]) => ({ href: `/guide/q/${s}`, label: e.title, kind: "question", sub: roomLabel(e.tag), iconSrc: roomIcon(e.tag) }));
}

/** 글 끝 '같이 보면 좋은 것'의 상품 칸 — 글에 적은 상품 먼저, 모자라면 방의 사주 짝으로, 겹치지 않게 */
export function nextProducts(e: QuestionEntry, n = 2): FortuneType[] {
  const pair = fortuneLinksForTag(e.tag).flatMap((l) => (l.fortuneType ? [l.fortuneType] : []));
  return [...new Set([...articleProducts(e), ...pair])].slice(0, n);
}

export function articleItem(slug: string, e: QuestionEntry): ArticleItem {
  return {
    href: `/guide/q/${slug}`,
    title: e.title,
    badge: articleBadge(e),
    room: roomLabel(e.tag),
    tone: articleTone(e),
    preview: e.opener,
    thumb: articleThumb(e),
    date: e.publishedAt,
  };
}

/** 첫 화면 '읽을거리': 맨 위 글(기한 남은 글 → 없으면 최신) + 나머지 최신 5편. 글만 — 배열법은 '타로 길잡이' 구역에 따로(섞은 안 12-06) */
export function hubFeed(all: All, today: string): { featured: ArticleItem | null; list: ArticleItem[] } {
  const sorted = newest(all);
  const top = sorted.find(([, e]) => e.featuredUntil !== undefined && e.featuredUntil >= today) ?? sorted[0];
  const featured = top ? articleItem(top[0], top[1]) : null;
  const list = sorted
    .filter(([slug]) => slug !== top?.[0])
    .slice(0, HUB_LIST_MAX)
    .map(([slug, e]) => articleItem(slug, e));
  return { featured, list };
}

/** 전체 글 게시판 — 글 최신순 */
export function boardArticles(all: All): ArticleItem[] {
  return newest(all).map(([slug, e]) => articleItem(slug, e));
}

/** 방 페이지·글 끝 '이 고민의 다른 글' — 그 방 글 최신순, 자기 글은 뺀다 */
export function roomArticles(room: string, all: All, exceptSlug?: string): ArticleItem[] {
  return newest(all)
    .filter(([slug, e]) => e.tag === room && slug !== exceptSlug)
    .map(([slug, e]) => articleItem(slug, e));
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
