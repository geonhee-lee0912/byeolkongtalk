// 고민 글 — data/seo/question-content.json 항목 하나가 /guide/q/{slug} 페이지 하나.
import questionContent from "../../data/seo/question-content.json";
import { findBannedPhrases } from "../content/banned-phrases.ts";
import { FORTUNE_CONFIG, type FortuneType } from "../fortune/types.ts";
import { INDEXABLE_FORTUNE_PATHS } from "./indexable.ts";
import { roomSlugs } from "./rooms.ts";
import { getAllCardSlugs } from "./tarot-slugs.ts";

export type QuestionEntry = {
  title: string;
  /** 검색 결과 설명문(40~160자) */
  description: string;
  /** 목록·글 머리 알약 — 없으면 방 해시태그 */
  badge?: string;
  /** 썸네일·글 머리 그림(public 경로) — 없으면 방 그림 */
  image?: string;
  /** 이 글에 이을 사주 상품 1~2 — 없으면 방의 사주 짝 */
  products?: FortuneType[];
  /** 방 슬러그(rooms.ts roomSlugs) */
  tag: string;
  /** 첫머리 손님 말풍선 */
  opener: string;
  /** 첫머리 별콩이 답 = 한 줄 답 */
  answer: string;
  /** tip = 그 절 아래 강조 칸 한 줄 */
  sections: { h: string; body: string; tip?: string }[];
  faq: { q: string; a: string }[];
  /** "이런 것도 물어볼 수 있어" 칩(2~4) */
  asks: string[];
  /** 관련 카드 슬러그 */
  cards?: string[];
  /** YYYY-MM-DD */
  publishedAt: string;
  /** YYYY-MM-DD — 이날까지 가이드 첫 화면 '지금 많이 찾는' 띠에 올린다(신년처럼 시기 타는 글) */
  featuredUntil?: string;
};

export const QUESTIONS = questionContent as Record<string, QuestionEntry>;

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const IMAGE_RE = /^\/[^\s]+\.(webp|png)$/;

// 형식만 보면 2026-12-32 가 통과하고, sitemap 의 toISOString 이 RangeError 로 사이트 sitemap 전체를 깨뜨린다.
// 2026-02-30 처럼 넘치는 날도 Date 가 3월로 굴려 받아 주므로, 되돌린 글자가 같은지까지 본다
function isRealDate(d: string): boolean {
  const t = Date.parse(`${d}T00:00:00Z`);
  return DATE_RE.test(d) && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
}

/** 오류 문장 목록(빈 배열 = 통과) */
export function validateQuestion(slug: string, e: QuestionEntry): string[] {
  const errs: string[] = [];
  if (!SLUG_RE.test(slug)) errs.push(`slug "${slug}" 는 영문 소문자·숫자 케밥이어야 해`);
  if (!roomSlugs().includes(e.tag)) errs.push(`tag "${e.tag}" 는 없는 방이야`);
  if (!e.title?.trim()) errs.push("title 이 비었어");
  const desc = (e.description ?? "").trim().length;
  if (desc < 40 || desc > 160) errs.push(`description 은 40~160자여야 해(지금 ${desc}자)`);
  if (e.badge !== undefined && (e.badge.trim().length < 1 || e.badge.trim().length > 10)) errs.push("badge 는 1~10자여야 해");
  if (e.image !== undefined && !IMAGE_RE.test(e.image)) errs.push("image 는 / 로 시작하는 webp·png 경로여야 해");
  if (e.products !== undefined) {
    if (e.products.length < 1 || e.products.length > 2) errs.push("products 는 1~2개여야 해");
    for (const t of e.products) {
      const c = FORTUNE_CONFIG[t];
      if (!c?.active || !INDEXABLE_FORTUNE_PATHS.includes(c.href)) errs.push(`products "${t}" 는 판매 중인 사주가 아니야`);
    }
  }
  (e.sections ?? []).forEach((s, i) => {
    if (s.tip !== undefined && !s.tip.trim()) errs.push(`sections[${i}].tip 이 비었어`);
  });
  if (!e.opener?.trim()) errs.push("opener 가 비었어");
  if (!e.answer?.trim()) errs.push("answer 가 비었어");
  // 분량(운영자 12-06 '더 길게'): 절 5~7개 · 본문(절 글+팁) 2,000자 이상 · 자주 묻는 질문 4개 이상
  const secs = e.sections?.length ?? 0;
  if (secs < 5 || secs > 7) errs.push(`sections 는 5~7개여야 해(지금 ${secs}개)`);
  const bodyLen = (e.sections ?? []).reduce((n, s) => n + (s.body ?? "").trim().length + (s.tip ?? "").trim().length, 0);
  if (bodyLen < 2000) errs.push(`본문(절 글+팁)은 2,000자 이상이어야 해(지금 ${bodyLen}자)`);
  if ((e.faq?.length ?? 0) < 4) errs.push("faq 는 4개 이상이어야 해");
  const asks = e.asks?.length ?? 0;
  if (asks < 2 || asks > 4) errs.push("asks 는 2~4개여야 해");
  // /concern 은 10자 미만이면 '다음'을 끈다 — 칩을 눌렀는데 막힌 채 도착하지 않게
  (e.asks ?? []).forEach((a, i) => {
    if ((a ?? "").trim().length < 10) errs.push(`asks[${i}] 는 10자 이상이어야 해(지금 ${(a ?? "").trim().length}자)`);
  });
  if (!isRealDate(e.publishedAt ?? "")) errs.push("publishedAt 은 실제 있는 YYYY-MM-DD 여야 해");
  if (e.featuredUntil !== undefined && !isRealDate(e.featuredUntil))
    errs.push("featuredUntil 은 실제 있는 YYYY-MM-DD 여야 해");
  const cardSlugs = new Set(getAllCardSlugs());
  for (const c of e.cards ?? []) if (!cardSlugs.has(c)) errs.push(`cards "${c}" 는 없는 카드야`);

  const texts: [string, string][] = [
    ["title", e.title ?? ""],
    ["description", e.description ?? ""],
    ["badge", e.badge ?? ""],
    ["opener", e.opener ?? ""],
    ["answer", e.answer ?? ""],
    ...(e.sections ?? []).flatMap((s, i): [string, string][] => [[`sections[${i}].h`, s.h], [`sections[${i}].body`, s.body], [`sections[${i}].tip`, s.tip ?? ""]]),
    ...(e.faq ?? []).flatMap((f, i): [string, string][] => [[`faq[${i}].q`, f.q], [`faq[${i}].a`, f.a]]),
    ...(e.asks ?? []).map((a, i): [string, string] => [`asks[${i}]`, a]),
  ];
  for (const [field, text] of texts) {
    const hit = findBannedPhrases(text);
    if (hit.length) errs.push(`${field} 에 금지 표현: ${hit.join(", ")}`);
  }
  return errs;
}

/** FAQPage JSON-LD 문자열 — `<` 를 이스케이프해 본문이 <script> 블록을 끝내지 못하게 한다 */
export function buildQuestionJsonLd(e: Pick<QuestionEntry, "faq">): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: e.faq.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  }).replace(/</g, "\\u003c");
}

export function questionSitemapEntries(
  baseUrl: string,
  all: Record<string, QuestionEntry> = QUESTIONS,
): { url: string; lastModified: Date; changeFrequency: "monthly"; priority: number }[] {
  return Object.entries(all).map(([slug, e]) => ({
    url: `${baseUrl}/guide/q/${slug}`,
    lastModified: new Date(e.publishedAt),
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));
}
