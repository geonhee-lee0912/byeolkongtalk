// 가이드 '고민 방' — 테마 페이지(/guide/themes/{slug}) 하나가 방 하나, 고민 글은 그 방 안에 쌓인다.
// 상담 태그 10개(SLUG_TO_TAG, 1:1 계약)는 그대로 두고, 상담 태그가 없는 방(금전운)은 여기서만 더한다.
// 순서·칩 구분은 앞으로 쓸 글의 양으로 정했다(12-05 키워드 조사, 운영자 승인).
import type { EmotionTag } from "../emotions.ts";
import { EMOTION_OPTIONS } from "../emotions.ts";
import type { FortuneType } from "../fortune/types.ts";
import { TAG_SPREADS, type SpreadType } from "../tarot/spreads.ts";
import { SLUG_TO_TAG } from "./tags.ts";

type ExtraRoom = { consultTag: EmotionTag; icon: string; hashtag: string; spreads: SpreadType[]; fortune: FortuneType[] };

/** 상담 태그가 없는 방 — 상담은 털어놓기로 잇고, 사주는 그 주제 상품으로 */
export const EXTRA_ROOMS: Record<string, ExtraRoom> = {
  money: {
    consultTag: "그냥 별콩이한테 털어놓고 싶어",
    icon: "/icons/fortune/wealth_year.webp",
    hashtag: "금전운",
    spreads: ["one_card", "two_card", "three_card"],
    fortune: ["wealth_year", "wealth_vessel"],
  },
};

/** 첫 화면 '고민별로 보기' 큰 카드 순서 — 글이 많이 쌓일 방 먼저 */
export const ROOM_ORDER: string[] = [
  "reunion",
  "new-love",
  "relationship-cooling",
  "contact-timing",
  "his-mind",
  "some",
  "career",
  "money",
];
/** 글을 거의 안 쓸 방 — 첫 화면에선 '그 밖의 고민' 칩으로만 */
export const MINOR_ROOMS: string[] = ["choice", "work-people", "free-talk"];

export function roomSlugs(): string[] {
  return [...Object.keys(SLUG_TO_TAG), ...Object.keys(EXTRA_ROOMS)];
}

export function roomConsultTag(slug: string): EmotionTag | undefined {
  return SLUG_TO_TAG[slug] ?? EXTRA_ROOMS[slug]?.consultTag;
}

export function roomSpreads(slug: string): SpreadType[] {
  const extra = EXTRA_ROOMS[slug];
  if (extra) return extra.spreads;
  const tag = SLUG_TO_TAG[slug];
  return tag ? TAG_SPREADS[tag] : [];
}

export function roomIcon(slug: string): string | undefined {
  return EXTRA_ROOMS[slug]?.icon ?? EMOTION_OPTIONS.find((o) => o.tag === SLUG_TO_TAG[slug])?.icon;
}

export function roomHashtag(slug: string): string | undefined {
  return EXTRA_ROOMS[slug]?.hashtag ?? EMOTION_OPTIONS.find((o) => o.tag === SLUG_TO_TAG[slug])?.hashtags[0];
}
