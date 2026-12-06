import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { contentMetadata } from "@/lib/seo/metadata";
import {
  findCardBySlug,
  buildCardSlug,
  getAllCardSlugs,
} from "@/lib/seo/tarot-slugs";
import { CARD_CONTENT as CONTENT } from "@/lib/seo/cards-content";
import { DAILY_CARD_LINK, fortuneLinksForTag } from "@/lib/seo/cross-links";
import type { RelatedLink } from "@/lib/seo/related";
import { getCard, getCardImagePath, type TarotCard } from "@/lib/tarot/cards";
import type { EmotionTag } from "@/lib/emotions";
import Icon from "@/components/common/Icon";
import GuideOpener from "@/components/seo/GuideOpener";
import AskChips from "@/components/seo/AskChips";
import AskInline from "@/components/seo/AskInline";
import StickyAsk from "@/components/seo/StickyAsk";
import GuideNext from "@/components/seo/GuideNext";

// 카드 뜻 검색은 대부분 연애 질문 — 이어서 묻기는 속마음 고민으로 연다(옛 GuideCta 와 같은 태그)
const CARD_TAG: EmotionTag = "걔 속마음이 궁금해";
const CARD_TAG_SLUG = "his-mind";

/** 본문이 작성된 카드만 발행 */
export function generateStaticParams() {
  return getAllCardSlugs()
    .filter((slug) => slug in CONTENT)
    .map((slug) => ({ slug }));
}
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const card = findCardBySlug(slug);
  const entry = CONTENT[slug];
  if (!card || !entry) return {};
  return contentMetadata({
    title: `${card.name_kr} 카드 의미 — 정방향·역방향 연애 타로`,
    description: `${entry.oneLiner} ${entry.intro.slice(0, 90)}`,
    path: `/guide/tarot-cards/${slug}`,
  });
}

const SECTIONS = [
  { id: "upright", h: "정방향 — 연애에서는" },
  { id: "reversed", h: "역방향 — 연애에서는" },
  { id: "position", h: "같은 카드도 자리마다 달라" },
  { id: "advice", h: "별콩이의 한마디" },
];

function cardLink(c: TarotCard | undefined): RelatedLink[] {
  if (!c) return [];
  const s = buildCardSlug(c);
  if (!(s in CONTENT)) return [];
  return [{ href: `/guide/tarot-cards/${s}`, label: `${c.name_kr} 카드 뜻`, kind: "card", iconSrc: getCardImagePath(c.id) }];
}

export default async function CardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const card = findCardBySlug(slug);
  const entry = CONTENT[slug];
  if (!card || !entry) notFound();

  const name = card.name_kr;
  // 2×2: 이전·다음 카드(공개된 것만) → 사주 1 → 무료 카드
  const next: RelatedLink[] = [
    ...cardLink(getCard(card.id - 1)),
    ...cardLink(getCard(card.id + 1)),
    ...fortuneLinksForTag(CARD_TAG_SLUG).slice(0, 1),
    DAILY_CARD_LINK,
  ];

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
            "@type": "Article",
            headline: `${name} 카드 의미 — 정방향·역방향`,
            author: { "@type": "Organization", name: "별콩톡" },
            image: `https://byeolkongtalk.com${getCardImagePath(card.id)}`,
          }).replace(/</g, "\\u003c"),
        }}
      />
      <nav className="text-11 text-text-light mb-3">
        <Link href="/guide/tarot-cards" className="hover:text-eye-purple">
          타로 카드 도감
        </Link>
        <span className="mx-1"><Icon name="chev_r" size={16} /></span>
        <span>{name}</span>
      </nav>

      <div className="flex items-start gap-3.5">
        <span className="relative shrink-0 w-[64px] h-[109px] rounded-lg overflow-hidden shadow-card">
          <Image src={getCardImagePath(card.id)} alt={`${name} 타로 카드`} fill sizes="64px" className="object-cover" />
        </span>
        <div className="min-w-0">
          <h1 className="font-display text-22 text-eye-purple leading-snug">{name} 카드 의미</h1>
          <p className="text-12 text-text-light mt-1">정방향 · 역방향 · 연애 타로 해석</p>
          <div className="flex flex-wrap gap-1 mt-2">
            {card.upright.map((k) => (
              <span key={k} className="text-11 font-bold text-accent bg-lilac-soft/60 px-2 py-0.5 rounded-full">
                #{k}
              </span>
            ))}
          </div>
        </div>
      </div>

      <GuideOpener label="이런 질문이라면" ask={`${name} 카드가 나왔어, 무슨 뜻이야?`}>
        <p className="font-bold text-eye-purple">{entry.oneLiner}</p>
        <p>{entry.intro}</p>
      </GuideOpener>

      <nav aria-label="목차" className="mt-6 bg-white/60 rounded-2xl px-4 py-3">
        <p className="text-12 font-bold text-text-light mb-1.5">목차</p>
        <ol className="space-y-1 text-13 text-accent">
          {SECTIONS.map((s, i) => (
            <li key={s.id}>
              <a href={`#${s.id}`}>{i + 1}. {s.h}</a>
            </li>
          ))}
        </ol>
      </nav>
      <div id="toc-end" aria-hidden />

      <div className="mt-6 space-y-6 text-14 text-eye-purple/90 leading-relaxed">
        <section id="upright" className="scroll-mt-20">
          <h2 className="text-16 font-bold text-eye-purple mb-2">{SECTIONS[0].h}</h2>
          <p>{entry.uprightLove}</p>
        </section>
        <section id="reversed" className="scroll-mt-20">
          <h2 className="text-16 font-bold text-eye-purple mb-2">{SECTIONS[1].h}</h2>
          <p>{entry.reversedLove}</p>
          <div className="flex flex-wrap gap-1 mt-2">
            {card.reversed.map((k) => (
              <span key={k} className="text-11 font-bold text-text-light bg-cream-warm px-2 py-0.5 rounded-full border border-lilac-soft">
                #{k}
              </span>
            ))}
          </div>
        </section>
        <section id="position" className="scroll-mt-20 card">
          <h2 className="text-16 font-bold text-eye-purple mb-2">{SECTIONS[2].h}</h2>
          <p>{entry.byPosition}</p>
          <AskChips
            tag={CARD_TAG}
            asks={[`내 배열에서 ${name} 카드는 어떤 뜻일까`]}
            page="card"
            slug={slug}
            title={null}
            surface="position"
          />
        </section>
      </div>

      <AskChips
        id="asks"
        tag={CARD_TAG}
        asks={[
          `${name} 카드가 재회 질문에 나왔어`,
          `${name} 카드가 역방향으로 나왔어`,
          `${name} 카드가 속마음 자리에 나왔어`,
        ]}
        page="card"
        slug={slug}
      />

      <section id="advice" className="scroll-mt-20 mt-8 text-14 text-eye-purple/90 leading-relaxed">
        <h2 className="text-16 font-bold text-eye-purple mb-2">{SECTIONS[3].h}</h2>
        <p>{entry.advice}</p>
      </section>

      <AskInline tag={CARD_TAG} page="card" slug={slug} />
      <GuideNext items={next} page="card" slug={slug} />
      <StickyAsk tag={CARD_TAG} page="card" slug={slug} afterId="toc-end" untilId="asks" />
    </article>
  );
}
