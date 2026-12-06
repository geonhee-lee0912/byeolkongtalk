import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import cardContent from "@/data/seo/card-content.json";
import spreadContent from "@/data/seo/spread-content.json";
import { contentMetadata } from "@/lib/seo/metadata";
import { QUESTIONS, buildQuestionJsonLd } from "@/lib/seo/questions";
import { relatedForQuestion, type RelatedLink } from "@/lib/seo/related";
import { fortuneLink } from "@/lib/seo/cross-links";
import { roomConsultTag } from "@/lib/seo/rooms";
import { TONE_TEXT, articleBadge, articleTone, buildArticleJsonLd, nextArticles, nextProducts, roomArticles, roomLabel } from "@/lib/seo/article-view";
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

const CARDS_PUBLISHED = cardContent as Record<string, unknown>;
const SPREADS_PUBLISHED = spreadContent as Record<string, unknown>;
const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ?? "https://byeolkongtalk.com";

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
  const others = roomArticles(e.tag, QUESTIONS, slug);
  // 글은 고민 방 안의 글 — 경로 표시를 방 이름으로(목록 칩·게시판 거르기와 같은 말)
  const roomName = roomLabel(e.tag);
  const related = relatedForQuestion(slug, e, QUESTIONS, CARDS_PUBLISHED, SPREADS_PUBLISHED);
  const cards = related
    .filter((l) => l.kind === "card")
    .map((l) => {
      const c = findCardBySlug(l.href.split("/").pop() ?? "");
      return { ...l, iconSrc: c ? getCardImagePath(c.id) : undefined, name: c?.name_kr ?? l.label };
    });
  // 같이 보면 좋은 것: 다른 글 2 + 상품 2(운영자 12-06). 상품은 따로 카드 없이 여기에만.
  // 글이 모자라면 배열법으로 채운다(검색 손님이 가장 많이 들어오는 길). 같은 고민 글은 위 '이 고민의 다른 글'이 맡는다
  const articles = nextArticles(slug, QUESTIONS);
  const spreads = related.filter((l) => l.kind === "spread").slice(0, 2 - articles.length);
  const next: RelatedLink[] = [...articles, ...spreads, ...nextProducts(e).map(fortuneLink)];

  return (
    <article>
      {/* 본문 json 은 LLM 초안이 들어오는 경로 — 여는 꺾쇠를 이스케이프해 스크립트 블록을 조기 종료시키지 못하게 한다 */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildQuestionJsonLd(e) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildArticleJsonLd(slug, e, BASE_URL) }} />

      {/* 경로 표시 — 가이드 › 고민 방 › 현재 글(운영자 12-06: 제목은 길어서 '현재 글'로 통일) */}
      <nav aria-label="경로" className="mb-3 flex min-w-0 items-center text-11 text-text-light">
        <Link href="/guide" className="shrink-0 hover:text-eye-purple">
          별콩이의 타로 보는 법
        </Link>
        <Icon name="chev_r" size={16} className="mx-0.5 shrink-0" />
        <Link href={`/guide/themes/${e.tag}`} className="shrink-0 hover:text-eye-purple">
          {roomName}
        </Link>
        <Icon name="chev_r" size={16} className="mx-0.5 shrink-0" />
        <span aria-current="page" className="shrink-0 font-bold text-eye-purple">
          현재 글
        </span>
      </nav>

      {/* 머리 표시 — 배경 없는 점 + 색 글자(운영자 12-06 C안). 색은 목록 칩과 같은 묶음 */}
      <span className={`inline-flex items-center gap-1.5 text-13 font-bold ${TONE_TEXT[articleTone(e)]}`}>
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
        {badge}
      </span>
      <h1 className="mt-2 font-display text-22 text-eye-purple leading-snug break-keep text-pretty">{e.title}</h1>

      {/* 손님 질문·별콩이 답 — 실제 타로톡 대화 화면 모양 그대로(운영자 12-06) */}
      <GuideOpener ask={e.opener}>
        <p>{e.answer}</p>
      </GuideOpener>
      {/* 첫 대화가 화면을 벗어나면 아래 '물어보기' 띠가 뜬다 */}
      <div id="opener-end" aria-hidden />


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
            {/* 팁 — 상자 없이 작은 머리말 + 본문과 같은 글자(운영자 12-06) */}
            {s.tip && (
              <div className="mt-3 break-keep">
                <p className="text-12 font-bold text-accent">별콩이 팁</p>
                <p className="mt-0.5">{s.tip}</p>
              </div>
            )}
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

      <GuideNext items={next} page="question" slug={slug} layout="list" />
      <StickyAsk tag={tag} page="question" slug={slug} afterId="opener-end" untilId="asks" />
    </article>
  );
}
