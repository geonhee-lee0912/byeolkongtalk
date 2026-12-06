import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import cardContent from "@/data/seo/card-content.json";
import spreadContent from "@/data/seo/spread-content.json";
import { contentMetadata } from "@/lib/seo/metadata";
import { QUESTIONS, buildQuestionJsonLd } from "@/lib/seo/questions";
import { relatedForQuestion, type RelatedLink } from "@/lib/seo/related";
import { DAILY_CARD_LINK, fortuneLinksForTag } from "@/lib/seo/cross-links";
import { roomConsultTag } from "@/lib/seo/rooms";
import { TAG_HERO } from "@/lib/seo/tag-hero";
import { articleBadge, articleProducts, articleThumb, buildArticleJsonLd, roomArticles } from "@/lib/seo/article-view";
import tagContent from "@/data/seo/tag-content.json";
import { findCardBySlug } from "@/lib/seo/tarot-slugs";
import { getCardImagePath } from "@/lib/tarot/cards";
import Icon from "@/components/common/Icon";
import GuideOpener from "@/components/seo/GuideOpener";
import AskChips from "@/components/seo/AskChips";
import AskInline from "@/components/seo/AskInline";
import StickyAsk from "@/components/seo/StickyAsk";
import GuideNext from "@/components/seo/GuideNext";
import ArticleList from "@/components/seo/ArticleList";
import FaqList from "@/components/seo/FaqList";
import InlineProduct from "@/components/seo/InlineProduct";

const CARDS_PUBLISHED = cardContent as Record<string, unknown>;
const SPREADS_PUBLISHED = spreadContent as Record<string, unknown>;
const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? "https://byeolkongtalk.com";
// design-allow: 그림 양끝을 풀어 주는 가림막(색 아님)
const HERO_EDGE = "linear-gradient(to right, transparent, black 5%, black 95%, transparent)";

export function generateStaticParams() {
  return Object.keys(QUESTIONS).map((slug) => ({ slug }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const e = QUESTIONS[slug];
  if (!e) return {};
  return contentMetadata({ title: e.title, description: e.description, path: `/guide/q/${slug}` });
}

/** 한글 읽기 ≈ 분당 500자 */
function readMinutes(texts: string[]): number {
  return Math.max(1, Math.round(texts.join("").length / 500));
}

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </>
  );
}

export default async function QuestionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const e = QUESTIONS[slug];
  const tag = e ? roomConsultTag(e.tag) : undefined;
  if (!e || !tag) notFound();

  const badge = articleBadge(e);
  const thumb = articleThumb(e);
  // 배경이 구워진 방 그림 — 방 배너처럼 자르지 않고 정비율로, 남는 양옆은 그림 가장자리 색으로 잇는다
  const hero = thumb.wide ? TAG_HERO[e.tag] : undefined;
  const product = articleProducts(e)[0];
  // 글 중간 상품 칸은 가운데 절 뒤에
  const productAfter = Math.ceil(e.sections.length / 2) - 1;
  const others = roomArticles(e.tag, QUESTIONS, slug);
  // 글은 고민 방 안의 글 — 경로 표시를 방 이름으로(방 페이지가 있을 때만 링크)
  const room = (tagContent as Record<string, { title: string }>)[e.tag];
  const roomName = room ? room.title.split("—")[0].trim() : undefined;
  const related = relatedForQuestion(slug, e, QUESTIONS, CARDS_PUBLISHED, SPREADS_PUBLISHED);
  const cards = related
    .filter((l) => l.kind === "card")
    .map((l) => {
      const c = findCardBySlug(l.href.split("/").pop() ?? "");
      return { ...l, iconSrc: c ? getCardImagePath(c.id) : undefined, name: c?.name_kr ?? l.label };
    });
  // 2×2: 배열법 최대 2 → 사주 1 → 무료 카드, 모자라면 사주 하나 더. 같은 고민 글은 위 '이 고민의 다른 글'이 맡는다
  const fortunes = fortuneLinksForTag(e.tag);
  const next: RelatedLink[] = [
    ...related.filter((l) => l.kind !== "card" && l.kind !== "question").slice(0, 2),
    ...fortunes.slice(0, 1),
    DAILY_CARD_LINK,
  ];
  if (next.length < 4 && fortunes[1]) next.splice(next.length - 1, 0, fortunes[1]);

  const minutes = readMinutes([e.answer, ...e.sections.map((s) => s.body), ...e.faq.map((f) => f.a)]);

  return (
    <article>
      {/* 본문 json 은 LLM 초안이 들어오는 경로 — 여는 꺾쇠를 이스케이프해 스크립트 블록을 조기 종료시키지 못하게 한다 */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildQuestionJsonLd(e) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildArticleJsonLd(slug, e, BASE_URL) }} />

      <nav className="text-11 text-text-light mb-3">
        <Link href="/guide" className="hover:text-eye-purple">
          별콩이의 타로 보는 법
        </Link>
        <span className="mx-1"><Icon name="chev_r" size={16} /></span>
        {roomName ? (
          <Link href={`/guide/themes/${e.tag}`} className="hover:text-eye-purple">
            {roomName}
          </Link>
        ) : (
          <span>고민 글</span>
        )}
      </nav>

      <span className="inline-block rounded-full bg-lilac-soft px-2.5 py-0.5 text-11 font-bold text-accent">{badge}</span>
      <h1 className="mt-2 font-display text-22 text-eye-purple leading-snug break-keep text-pretty">{e.title}</h1>
      <p className="text-12 text-text-light mt-1">별콩이 · {minutes}분 읽기</p>

      {/* 그림 띠 — 장식(제목이 정보를 전한다). 그림은 자르지 않는다(스펙 §5.5) */}
      <div
        className="relative mt-4 h-[128px] overflow-hidden rounded-2xl bg-lilac-soft"
        style={hero?.bg ? { background: hero.bg } : undefined}
        aria-hidden
      >
        {hero?.bg ? (
          <div className="relative h-full aspect-[900/672] mx-auto" style={{ maskImage: HERO_EDGE, WebkitMaskImage: HERO_EDGE }}>
            <Image src={thumb.src} alt="" fill sizes="172px" className="object-contain" />
          </div>
        ) : (
          <Image src={thumb.src} alt="" fill sizes="(max-width: 448px) 92vw, 400px" className="object-contain py-2" />
        )}
      </div>

      <GuideOpener ask={e.opener}>
        <p>{e.answer}</p>
      </GuideOpener>

      <nav aria-label="목차" className="mt-6 bg-white/60 rounded-2xl px-4 py-3">
        <p className="text-12 font-bold text-text-light mb-1.5">이 글에서</p>
        <ol className="space-y-1 text-13 text-accent">
          {e.sections.map((s, i) => (
            <li key={i}>
              <a href={`#s${i + 1}`}>{i + 1}. {s.h}</a>
            </li>
          ))}
        </ol>
      </nav>
      <div id="toc-end" aria-hidden />

      <div className="mt-6 space-y-6 text-14 text-eye-purple/90 leading-relaxed">
        {e.sections.map((s, i) => (
          <section key={i} id={`s${i + 1}`} className="scroll-mt-20">
            <h2 className="flex items-start gap-2 text-16 font-bold text-eye-purple mb-2 break-keep">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-accent text-12 text-white">{i + 1}</span>
              <span>{s.h}</span>
            </h2>
            <div className="space-y-3">
              <Paragraphs text={s.body} />
            </div>
            {s.tip && <p className="card-inner mt-3 text-13 text-eye-purple leading-relaxed break-keep">{s.tip}</p>}
            {i === productAfter && product && <InlineProduct type={product} lead="더 깊이 보고 싶다면" />}
            {i === 0 && cards.length > 0 && (
              <div className="mt-5 card">
                <p className="text-13 font-bold text-eye-purple mb-2.5">이 고민에 자주 나오는 카드</p>
                <div className="flex gap-3 overflow-x-auto">
                  {cards.map((c) => (
                    <Link key={c.href} href={c.href} className="shrink-0 w-[64px] flex flex-col items-center gap-1">
                      {c.iconSrc && (
                        <span className="relative w-[56px] h-[95px] rounded-lg overflow-hidden shadow-card">
                          <Image src={c.iconSrc} alt={`${c.name} 타로 카드`} fill sizes="56px" className="object-cover" />
                        </span>
                      )}
                      <span className="text-11 font-bold text-accent text-center">{c.name}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        ))}
      </div>

      <AskChips id="asks" tag={tag} asks={e.asks} page="question" slug={slug} />
      <AskInline tag={tag} page="question" slug={slug} />

      <h2 className="text-15 font-bold text-eye-purple mt-8 mb-2">자주 묻는 질문</h2>
      <FaqList faq={e.faq} />

      {others.length > 0 && (
        <>
          <h2 className="text-15 font-bold text-eye-purple mt-8 mb-2.5">이 고민의 다른 글</h2>
          <ArticleList items={others} />
        </>
      )}

      <GuideNext items={next} page="question" slug={slug} />
      <StickyAsk tag={tag} page="question" slug={slug} afterId="toc-end" untilId="asks" />
    </article>
  );
}
