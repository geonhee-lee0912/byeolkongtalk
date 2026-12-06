import Image from "next/image";
import Link from "next/link";
import tagContent from "@/data/seo/tag-content.json";
import spreadContent from "@/data/seo/spread-content.json";
import cardContent from "@/data/seo/card-content.json";
import { contentMetadata } from "@/lib/seo/metadata";
import { QUESTIONS } from "@/lib/seo/questions";
import { HUB_SPREADS, hubFeed, roomPills } from "@/lib/seo/article-view";
import { buildSpreadSlug } from "@/lib/seo/spread-slugs";
import { SPREAD_INFO } from "@/lib/tarot/spreads";
import Icon from "@/components/common/Icon";
import ArticleList from "@/components/seo/ArticleList";
import FeaturedArticle from "@/components/seo/FeaturedArticle";
import SpreadBacks from "@/components/seo/SpreadBacks";

export const metadata = contentMetadata({
  title: "별콩이의 타로 보는 법 — 고민별 타로 배열·무료 오늘의 카드",
  description:
    "재회·속마음·연락운 같은 고민을 타로로 보는 법과 배열법을 별콩이가 정리했어. 오늘의 카드는 가입 없이 무료.",
  path: "/guide",
});

// '지금 많이 찾는' 띠는 글의 featuredUntil 과 오늘을 비교한다 — 정적 페이지라 하루에 한 번 다시 만든다
export const revalidate = 86400;

const THEMES = tagContent as Record<string, { title: string }>;
const SPREADS = spreadContent as Record<string, unknown>;
const CARDS = cardContent as Record<string, unknown>;

// 히어로 그림(900×672)엔 위→아래 바탕색이 구워져 있다 — 원본 가장자리 색을 10% 높이마다 잰 값으로 좌우를 잇고,
// 그림 양끝(글자·캐릭터 없는 14%)만 풀어 경계를 숨긴다. 그림을 바꾸면 이 값도 다시 잴 것.
// design-allow: 그림에 구워진 바탕을 좌우로 잇는 색(장식 그라데이션 아님)
const HERO_BG = "linear-gradient(to bottom, rgb(244 231 253) 0%, rgb(243 232 253) 10%, rgb(241 229 251) 20%, rgb(238 227 250) 30%, rgb(236 223 248) 40%, rgb(231 218 243) 50%, rgb(229 215 240) 60%, rgb(225 208 238) 70%, rgb(220 204 236) 80%, rgb(217 203 235) 90%, rgb(215 200 231) 100%)";
// design-allow: 그림 양끝을 풀어 주는 가림막(색 아님)
const HERO_EDGE = "linear-gradient(to right, transparent, black 14%, black 86%, transparent)";

export default function GuideHome() {
  // 잡지형(12-06 운영자): 글이 주인공 — 고민은 알약 줄로 줄이고, 맨 위 글 한 장 + 새로 올라온 글 목록.
  // 글이 적으면 목록을 배열법 글로 채운다(빈 칸 없이). 설계 docs/superpowers/specs/2026-12-06-가이드-잡지형-화면-design.md
  const pills = roomPills(THEMES);
  const { featured, list } = hubFeed(QUESTIONS, SPREADS, new Date().toISOString().slice(0, 10));
  const spreads = HUB_SPREADS.filter((t) => t in SPREADS);
  const hasCards = Object.keys(CARDS).length > 0;

  return (
    <div>
      {/* 히어로 — 콘텐츠 존의 얼굴. 장식이므로 alt=""(정보는 h1·본문이 전달).
          화면 절반이던 4:3 → 낮은 배너, 그림은 자르지 않고 정비율로 줄여 가운데(디자인 다듬기 묶음 9 ③ H3, 운영자 11-22) */}
      <div className="w-full aspect-[21/10] rounded-2xl overflow-hidden mb-4" style={{ background: HERO_BG }}>
        <div
          className="relative h-full aspect-[900/672] mx-auto"
          style={{ maskImage: HERO_EDGE, WebkitMaskImage: HERO_EDGE }}
        >
          <Image
            src="/guide-hub-hero.webp"
            alt=""
            fill
            sizes="(max-width: 448px) 64vw, 288px"
            className="object-contain"
            aria-hidden
          />
        </div>
      </div>

      {/* 앱에선 앱 머리 '타로 보는 법'과 두 번이라 숨긴다(web-only) — 웹·검색엔 h1 그대로 */}
      <h1 className="web-only mb-1.5 font-display text-22 text-eye-purple">
        별콩이의 타로 보는 법
      </h1>
      <p className="text-13 text-text-light leading-relaxed break-keep">
        고민별로 카드 펼치는 법, 별콩이가 정리해 뒀어.
      </p>

      <h2 className="text-15 font-bold text-eye-purple mt-5 mb-2.5">고민 골라 읽기</h2>
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
        {pills.map((p) => (
          <Link
            key={p.slug}
            href={`/guide/themes/${p.slug}`}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-white shadow-card py-1.5 pl-1.5 pr-3"
          >
            {p.iconSrc && <Image src={p.iconSrc} alt="" width={24} height={24} className="rounded-full bg-lilac-soft" aria-hidden />}
            <span className="whitespace-nowrap text-13 font-bold text-eye-purple">{p.label}</span>
          </Link>
        ))}
      </div>

      {featured && (
        <>
          <h2 className="text-15 font-bold text-eye-purple mt-6 mb-2.5">지금 많이 찾는</h2>
          <FeaturedArticle item={featured} />
        </>
      )}

      {list.length > 0 && (
        <>
          <h2 className="text-15 font-bold text-eye-purple mt-6 mb-2.5">새로 올라온 글</h2>
          <ArticleList items={list} />
        </>
      )}

      <h2 className="text-15 font-bold text-eye-purple mt-6 mb-2.5">무료로 바로 보기</h2>
      <Link href="/free/daily-card" className="flex items-center gap-3 rounded-2xl bg-gold-wash p-3.5">
        <Image src="/icons/fortune/tarot_daily.webp" alt="" width={48} height={48} className="rounded-xl shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-14 font-bold text-eye-purple">오늘의 카드</span>
          <span className="mt-0.5 block text-12 text-text-light">가입 없이 한 장, 무료</span>
        </span>
        {/* 이 화면의 주 버튼 하나(묶음 9) — 띠 전체가 링크라 버튼 모양만 */}
        <span className="btn btn-primary btn-sm shrink-0">뽑기</span>
      </Link>

      {spreads.length > 0 && (
        <>
          <div className="mt-6 mb-2.5 flex items-center justify-between">
            <h2 className="text-15 font-bold text-eye-purple">배열법으로 보기</h2>
            <Link href="/guide/spreads" className="inline-flex items-center text-12 font-bold text-accent">
              모아 보기 <Icon name="chev_r" size={14} />
            </Link>
          </div>
          <div className="flex gap-2.5 overflow-x-auto scrollbar-hide pb-1">
            {spreads.map((t) => (
              <Link key={t} href={`/guide/spreads/${buildSpreadSlug(t)}`} className="card flex w-[112px] shrink-0 flex-col items-center gap-1.5 px-2 py-3">
                <SpreadBacks count={SPREAD_INFO[t].cardCount} size="md" />
                <span className="text-13 font-bold text-eye-purple whitespace-nowrap">{SPREAD_INFO[t].label}</span>
                <span className="text-11 text-text-light">{SPREAD_INFO[t].cardCount}장</span>
              </Link>
            ))}
          </div>
        </>
      )}

      {hasCards && (
        <Link href="/guide/tarot-cards" className="card transition mt-6 block">
          <p className="text-14 font-bold text-eye-purple">타로 카드 도감</p>
          <p className="text-12 text-text-light mt-0.5">78장의 의미, 연애 맥락으로</p>
        </Link>
      )}
    </div>
  );
}
