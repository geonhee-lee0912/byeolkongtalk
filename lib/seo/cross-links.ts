// 고민 글·카드 글 → 사주 상품·무료 카드 연결.
// 짝은 새로 정하지 않는다 — 결과 화면 크로스셀 규칙(SAJU_BY_CATEGORY·RELATED_SAJU)에서 그대로 끌어온다.
// 표를 두 벌로 두면 한쪽만 고쳐져 갈라진다.
import { RELATED_SAJU, SAJU_BY_CATEGORY } from "../../components/upsell/cross-cards.ts";
import { currentFortuneConfig, type FortuneType } from "../fortune/types.ts";
import { EMOTION_TO_CATEGORY } from "../tarot/spreads.ts";
import { indexableFortunePaths } from "./indexable.ts";
import type { RelatedLink } from "./related.ts";
import { EXTRA_ROOMS } from "./rooms.ts";
import { SLUG_TO_TAG } from "./tags.ts";

function pairFor(tagSlug: string): FortuneType[] {
  // 상담 태그가 없는 방(금전운)은 방에 적어 둔 사주 짝을 쓴다
  const extra = EXTRA_ROOMS[tagSlug]?.fortune;
  if (extra) return extra.filter((t) => indexableFortunePaths().includes(currentFortuneConfig(t).href));
  const primary = SAJU_BY_CATEGORY[EMOTION_TO_CATEGORY[SLUG_TO_TAG[tagSlug]]];
  const second = RELATED_SAJU[primary]?.[0];
  return [primary, ...(second ? [second] : [])].filter((t) =>
    indexableFortunePaths().includes(currentFortuneConfig(t).href),
  );
}

/** 태그 슬러그 → 사주 상품 설명 페이지 경로(1~2개) */
export const TAG_FORTUNE: Record<string, string[]> = Object.fromEntries(
  Object.keys(SLUG_TO_TAG).map((slug) => [slug, pairFor(slug).map((t) => currentFortuneConfig(t).href)]),
);

/** 사주 상품 하나 → '같이 보면 좋은 것' 칸 */
// 연도별 판 상품(연애·재물·이직·연간 사주 분석)은 지금 파는 최신 판의 이름·주소 — 고정 표(FORTUNE_CONFIG)엔 2026판 이름이 있다.
// 인자를 하나만 받는다: `.map(fortuneLink)` 로 불려서 둘째 인자 자리에 배열 번호가 들어온다.
export function fortuneLink(t: FortuneType): RelatedLink {
  return fortuneLinkAt(t, new Date());
}

/** fortuneLink 의 날짜를 정해 부르는 판(테스트용). */
export function fortuneLinkAt(t: FortuneType, now: Date): RelatedLink {
  const c = currentFortuneConfig(t, now);
  return { href: c.href, label: c.label, kind: "fortune", sub: "사주", fortuneType: t };
}

export function fortuneLinksForTag(tagSlug: string): RelatedLink[] {
  return pairFor(tagSlug).map(fortuneLink);
}

export const DAILY_CARD_LINK: RelatedLink = { href: "/free/daily-card", label: "오늘의 카드", kind: "free" };
