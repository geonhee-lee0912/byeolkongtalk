import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import tagContent from "@/data/seo/tag-content.json";
import spreadContent from "@/data/seo/spread-content.json";
import { contentMetadata } from "@/lib/seo/metadata";
import { roomConsultTag, roomSlugs, roomSpreads } from "@/lib/seo/rooms";
import { QUESTIONS } from "@/lib/seo/questions";
import { roomArticles } from "@/lib/seo/article-view";
import { fortuneLinksForTag } from "@/lib/seo/cross-links";
import { buildSpreadSlug } from "@/lib/seo/spread-slugs";
import { SPREAD_INFO } from "@/lib/tarot/spreads";
import GuideCta from "@/components/seo/GuideCta";
import SpreadBacks from "@/components/seo/SpreadBacks";
import ArticleList from "@/components/seo/ArticleList";
import GuideNext from "@/components/seo/GuideNext";
import Crumbs from "@/components/seo/Crumbs";
import FaqList from "@/components/seo/FaqList";
import Icon from "@/components/common/Icon";

interface TagEntry {
  title: string;
  intro: string;
  faq: { q: string; a: string }[];
}
const CONTENT = tagContent as Record<string, TagEntry>;
const SPREADS_PUBLISHED = spreadContent as Record<string, unknown>;

/** 본문이 작성된 태그만 발행 (thin page 방지 — json 에 항목 추가 = 페이지 발행) */
export function generateStaticParams() {
  return roomSlugs()
    .filter((slug) => slug in CONTENT)
    .map((tag) => ({ tag }));
}
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tag: string }>;
}): Promise<Metadata> {
  const { tag } = await params;
  const entry = CONTENT[tag];
  if (!entry) return {};
  return contentMetadata({
    title: entry.title,
    description: entry.intro.slice(0, 120),
    path: `/guide/themes/${tag}`,
  });
}

export default async function ThemePage({
  params,
}: {
  params: Promise<{ tag: string }>;
}) {
  const { tag } = await params;
  const emotionTag = roomConsultTag(tag);
  const entry = CONTENT[tag];
  if (!emotionTag || !entry) notFound();

  // 본문이 작성된 스프레드만 링크 (배치 발행 중 깨진 링크 방지)
  const spreads = roomSpreads(tag).filter(
    (s) => s in SPREADS_PUBLISHED
  );
  // 이 방에 쌓인 고민 글 — 방(테마)이 큰 검색어를, 글이 작은 검색어를 맡고 서로 잇는다
  const questions = roomArticles(tag, QUESTIONS);

  return (
    <article>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          // 본문 json 은 LLM 초안이 들어오는 경로다. 여는 꺾쇠를 유니코드 이스케이프로
          // 바꿔서 본문에 섞인 스크립트 종료 태그가 이 블록을 조기 종료시키지 못하게 막는다.
          // JSON 파서가 이스케이프를 원래 문자로 되돌리므로 JSON-LD 유효성에는 영향이 없다.
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: entry.faq.map((f) => ({
              "@type": "Question",
              name: f.q,
              acceptedAnswer: { "@type": "Answer", text: f.a },
            })),
          }).replace(/</g, "\\u003c"),
        }}
      />
      {/* 그림 띠 없이 경로 다음 바로 제목 — 글 상세와 같은 머리(운영자 12-06 ①A) */}
      <Crumbs items={[{ href: "/guide", label: "별콩이의 타로 보는 법" }]} current={entry.title.split("—")[0].trim()} />

      <h1 className="font-display text-22 text-eye-purple leading-snug break-keep text-pretty">
        {entry.title}
      </h1>
      {/* 소개는 3줄만 보이고 '더 읽기'로 펼친다 — 글은 HTML 에 그대로(검색엔진이 다 읽는다), CSS 로만 접는다 */}
      <div className="mt-4">
        <input id="intro-more" type="checkbox" className="peer sr-only" />
        <p className="text-14 text-eye-purple/90 leading-relaxed line-clamp-3 peer-checked:line-clamp-none">
          {entry.intro}
        </p>
        <label htmlFor="intro-more" className="mt-1 inline-block cursor-pointer text-12 font-bold text-accent peer-checked:hidden">
          더 읽기
        </label>
      </div>

      {questions.length > 0 && (
        <>
          <h2 className="text-15 font-bold text-eye-purple mt-6 mb-2">
            이 고민의 글
          </h2>
          <ArticleList items={questions} />
        </>
      )}

      {spreads.length > 0 && (
        <>
          <h2 className="text-15 font-bold text-eye-purple mt-6 mb-2">
            이 고민에 맞는 스프레드
          </h2>
          {/* 큰 버튼 다섯 → 한 카드 목록(디자인 다듬기 묶음 9 ⑤ T1, 운영자 11-22) — 카드 그림은 타로 고르기(SpreadPicker)와 같은 밤 뒷면을 작게 */}
          <div className="bg-white rounded-2xl shadow-card overflow-hidden divide-y divide-lilac-mid/25">
            {spreads.map((s) => {
              const info = SPREAD_INFO[s];
              return (
                <Link key={s} href={`/guide/spreads/${buildSpreadSlug(s)}`} className="flex items-center gap-3 px-3.5 py-3">
                  <SpreadBacks count={info.cardCount} />
                  <span className="flex-1 min-w-0 break-keep">
                    <span className="block text-14 font-bold text-eye-purple">
                      {info.label} <span className="text-12 leading-[21px] font-normal text-text-light whitespace-nowrap">{info.cardCount}장</span>
                    </span>
                    <span className="block text-12 text-text-light">{info.tagline}</span>
                  </span>
                  <Icon name="chev_r" size={16} className="text-text-light" />
                </Link>
              );
            })}
          </div>
        </>
      )}

      {/* 상품은 다른 가이드 화면의 '같이 보면 좋은 것'과 같은 줄(사주 상품 딱지 + 가격, 운영자 12-06 ②A) */}
      <GuideNext items={fortuneLinksForTag(tag)} page="theme" slug={tag} title="이 고민과 이어지는 것" />
      <GuideCta tag={emotionTag} label="이 고민 별콩이한테 물어보기" />

      <h2 className="text-15 font-bold text-eye-purple mt-8 mb-2">
        자주 묻는 질문
      </h2>
      <FaqList faq={entry.faq} />
    </article>
  );
}
