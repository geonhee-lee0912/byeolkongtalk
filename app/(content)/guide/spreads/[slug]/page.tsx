import type { Metadata } from "next";
import { notFound } from "next/navigation";
import spreadContent from "@/data/seo/spread-content.json";
import { contentMetadata } from "@/lib/seo/metadata";
import { SPREAD_TAG, findSpreadBySlug, getAllSpreadSlugs } from "@/lib/seo/spread-slugs";
import tagContent from "@/data/seo/tag-content.json";
import { QUESTIONS } from "@/lib/seo/questions";
import { nextForSpread, questionsForSpread, spreadCtaCopy } from "@/lib/seo/guide-links";
import {
  SPREAD_INFO,
  getPositionLabels,
  getSpreadDescription,
} from "@/lib/tarot/spreads";
import GuideCta from "@/components/seo/GuideCta";
import GuideNext from "@/components/seo/GuideNext";
import ArticleList from "@/components/seo/ArticleList";
import Crumbs from "@/components/seo/Crumbs";
import SpreadDiagram from "@/components/seo/SpreadDiagram";

interface SpreadEntry {
  whenToUse: string;
  howToRead: string;
}
const CONTENT = spreadContent as Record<string, SpreadEntry>;
const THEMES = tagContent as Record<string, { title: string }>;

/** label 이 이미 "스프레드"로 끝나는 3종(관계·재회·가능성)에서 "스프레드 스프레드" 중복을 막는다 */
const spreadTitle = (label: string) =>
  label.includes("스프레드") ? `${label} 보는 법` : `${label} 스프레드 보는 법`;

/** 본문이 작성된 스프레드만 발행 */
export function generateStaticParams() {
  return getAllSpreadSlugs()
    .filter((slug) => {
      const t = findSpreadBySlug(slug);
      return t !== undefined && t in CONTENT;
    })
    .map((slug) => ({ slug }));
}
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const type = findSpreadBySlug(slug);
  if (!type || !(type in CONTENT)) return {};
  const info = SPREAD_INFO[type];
  return contentMetadata({
    title: `${spreadTitle(info.label)} — 타로 ${info.cardCount}장 배열`,
    description: CONTENT[type].whenToUse.slice(0, 120),
    path: `/guide/spreads/${slug}`,
  });
}

export default async function SpreadPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const type = findSpreadBySlug(slug);
  if (!type || !(type in CONTENT)) notFound();

  const info = SPREAD_INFO[type];
  const entry = CONTENT[type];
  const labels = getPositionLabels(type, "default", null);
  // 검색 손님이 실제로 들어오는 곳 — 상담 버튼 하나로 끝나지 않게 고민 글·테마·사주·무료 카드로 잇는다
  const questions = questionsForSpread(type, QUESTIONS);
  const next = nextForSpread(type, THEMES, CONTENT);
  const cta = spreadCtaCopy(type);

  return (
    <article>
      <Crumbs
        items={[
          { href: "/guide", label: "별콩이의 타로 보는 법" },
          { href: "/guide/spreads", label: "스프레드 가이드" },
        ]}
        current="현재 글"
      />

      <h1 className="font-display text-22 text-eye-purple leading-snug">
        {spreadTitle(info.label)}
      </h1>
      <p className="text-12 text-text-light mt-1">
        {info.cardCount}장 배열 · {getSpreadDescription(type, "default")}
      </p>

      <SpreadDiagram type={type} labels={labels} />

      <section className="space-y-5 text-14 text-eye-purple/90 leading-relaxed mt-5">
        <div>
          <h2 className="text-15 font-bold text-eye-purple mb-1.5">
            언제 펼치는 배열일까
          </h2>
          <p>{entry.whenToUse}</p>
        </div>
        <div>
          <h2 className="text-15 font-bold text-eye-purple mb-1.5">
            포지션 읽는 순서
          </h2>
          <p className="mt-3">{entry.howToRead}</p>
        </div>
      </section>

      {questions.length > 0 && (
        <section className="mt-8">
          <h2 className="text-15 font-bold text-eye-purple mb-2.5">이 배열로 볼 수 있는 고민</h2>
          {/* 글 목록과 같은 모양 — 점 표시·날짜·질문 미리보기(운영자 12-06 ③A) */}
          <ArticleList items={questions} />
        </section>
      )}

      <GuideCta
        tag={SPREAD_TAG[type]}
        label={cta.label}
        heading="혼자 펼치기 어렵다면"
        sub={cta.sub}
      />

      <GuideNext items={next} page="spread" slug={slug} />
    </article>
  );
}
