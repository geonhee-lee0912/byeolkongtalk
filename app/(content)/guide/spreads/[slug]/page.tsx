import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import spreadContent from "@/data/seo/spread-content.json";
import { contentMetadata } from "@/lib/seo/metadata";
import { SPREAD_TAG, findSpreadBySlug, getAllSpreadSlugs } from "@/lib/seo/spread-slugs";
import tagContent from "@/data/seo/tag-content.json";
import { QUESTIONS } from "@/lib/seo/questions";
import { nextForSpread, questionsForSpread } from "@/lib/seo/guide-links";
import {
  SPREAD_INFO,
  getPositionLabels,
  getSpreadDescription,
} from "@/lib/tarot/spreads";
import GuideCta from "@/components/seo/GuideCta";
import GuideNext from "@/components/seo/GuideNext";
import SpreadDiagram from "@/components/seo/SpreadDiagram";
import Icon from "@/components/common/Icon";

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

  return (
    <article>
      <nav className="text-11 text-text-light mb-3">
        <Link href="/guide/spreads" className="hover:text-eye-purple">
          스프레드 가이드
        </Link>
        <span className="mx-1"><Icon name="chev_r" size={16} /></span>
        <span>{info.label}</span>
      </nav>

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
          <div className="flex flex-col gap-2.5">
            {questions.map((l) => (
              <Link key={l.href} href={l.href} className="card transition">
                <p className="text-14 font-bold text-eye-purple break-keep">{l.label}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <GuideCta
        tag={SPREAD_TAG[type]}
        label="이 스프레드로 상담 받기"
        heading="혼자 펼치기 어렵다면"
        sub="별콩이가 이 배열로 같이 봐 줄게"
      />

      <GuideNext items={next} page="spread" slug={slug} />
    </article>
  );
}
