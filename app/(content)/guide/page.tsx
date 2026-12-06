import Image from "next/image";
import Link from "next/link";
import spreadContent from "@/data/seo/spread-content.json";
import cardContent from "@/data/seo/card-content.json";
import { contentMetadata } from "@/lib/seo/metadata";
import { QUESTIONS } from "@/lib/seo/questions";
import { HUB_SPREADS, hubFeed } from "@/lib/seo/article-view";
import { buildSpreadSlug } from "@/lib/seo/spread-slugs";
import { SPREAD_INFO } from "@/lib/tarot/spreads";
import Icon from "@/components/common/Icon";
import ArticleList from "@/components/seo/ArticleList";
import FeaturedArticle from "@/components/seo/FeaturedArticle";
import SpreadBacks from "@/components/seo/SpreadBacks";

export const metadata = contentMetadata({
  title: "별콩이의 타로 보는 법 — 고민별 타로 글·배열법",
  description:
    "재회·속마음·연락운 같은 고민을 타로로 보는 법과 배열법을 별콩이가 정리했어. 고민별 글을 읽고 별콩이에게 바로 물어봐.",
  path: "/guide",
});

// '지금 많이 찾는' 띠는 글의 featuredUntil 과 오늘을 비교한다 — 정적 페이지라 하루에 한 번 다시 만든다
export const revalidate = 86400;

const SPREADS = spreadContent as Record<string, unknown>;
const CARDS = cardContent as Record<string, unknown>;

export default function GuideHome() {
  // 두 구역(운영자 12-06 섞은 안): 읽을거리(맨 위 글·새로 올라온 글) / 타로 길잡이(별마루·배열법).
  // 고민 방 칸은 뺐다(운영자 12-06) — 고민 방 페이지는 남기고 검색·글 머리 경로로 들어간다.
  // 분류는 고민 방 하나로 — 글 칩·게시판 거르기·고민 칸이 같은 이름. 설계 docs/superpowers/specs/2026-12-06-가이드-잡지형-화면-design.md
  const { featured, list } = hubFeed(QUESTIONS, new Date().toISOString().slice(0, 10));
  const spreads = HUB_SPREADS.filter((t) => t in SPREADS);
  const hasCards = Object.keys(CARDS).length > 0;

  return (
    <div>
      {/* 앱에선 앱 머리 '타로 보는 법'과 두 번이라 숨긴다(web-only) — 웹·검색엔 h1 그대로 */}
      <h1 className="web-only mb-1.5 font-display text-22 text-eye-purple">
        별콩이의 타로 보는 법
      </h1>
      <p className="text-13 text-text-light leading-relaxed break-keep">
        재회·짝사랑·연락운처럼 마음에 걸리는 고민을 타로로 어떻게 보는지, 별콩이가 글과 배열법으로 정리해 뒀어. 읽다가 더 궁금해지면 별콩이한테 바로 물어봐.
      </p>

      {/* 구역 1 — 읽을거리 */}
      {featured && (
        <>
          <ZoneTitle title="읽을거리" sub="별콩이가 고민마다 써 둔 글이야." />
          <h3 className="text-15 font-bold text-eye-purple mb-2.5">지금 많이 찾는</h3>
          <FeaturedArticle item={featured} />
        </>
      )}

      {list.length > 0 && (
        <>
          <div className="mt-6 mb-2.5 flex items-center justify-between">
            <h3 className="text-15 font-bold text-eye-purple">새로 올라온 글</h3>
            <Link href="/guide/articles" className="inline-flex items-center text-12 font-bold text-accent">
              전체 글 보기 <Icon name="chev_r" size={14} />
            </Link>
          </div>
          <ArticleList items={list} />
        </>
      )}

      {/* 구역 2 — 타로 길잡이. 글 구역과 선으로 나눈다 */}
      <div className="mt-10 border-t border-lilac-mid/40 pt-2">
        <ZoneTitle title="타로 길잡이" sub="오늘의 흐름과, 배열마다 타로 보는 법을 모아 뒀어." />
      </div>

      {/* 타로톡 소개로 잇는 칸(운영자 12-06) — 검색 손님 입구 페이지로 가는 사이트 안 길은 여기 하나 */}
      <h3 className="text-15 font-bold text-eye-purple mb-2.5">별콩이랑 타로 보기</h3>
      <Link href="/guide/tarot-talk" className="card mb-6 flex items-center gap-3 p-3.5">
        <Image src="/byeolkong-tarot.png" alt="" width={48} height={48} className="rounded-xl bg-lilac-soft shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-14 font-bold text-eye-purple break-keep">타로톡 소개</span>
          <span className="mt-0.5 block text-12 text-text-light break-keep">고민을 적고 별콩이랑 대화로 보는 타로</span>
        </span>
        <Icon name="chev_r" size={18} className="shrink-0 text-text-light" />
      </Link>

      {/* 별마루로 잇는 띠(운영자 12-06) — 그날의 흐름은 로그인해야 보이니 띠에 미리 적는다 */}
      <h3 className="text-15 font-bold text-eye-purple mb-2.5">매일 무료로 보기</h3>
      <Link href="/byeolmaru/day" className="card flex flex-wrap items-center gap-3 p-3.5">
        <Image src="/byeolmaru-byeolkong.webp" alt="" width={48} height={48} className="rounded-xl bg-lilac-soft p-0.5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-14 font-bold text-eye-purple break-keep">오늘의 사주·타로</span>
          <span className="mt-0.5 block text-12 text-text-light break-keep">별마루 · 매일 무료</span>
        </span>
        {/* 이 화면의 주 버튼 하나(묶음 9) — 띠 전체가 링크라 버튼 모양만 */}
        <span className="btn btn-primary btn-sm w-full">로그인하고 보러 가기</span>
      </Link>

      {spreads.length > 0 && (
        <>
          <div className="mt-6 mb-2.5 flex items-center justify-between">
            <h3 className="text-15 font-bold text-eye-purple">배열법으로 보기</h3>
            <Link href="/guide/spreads" className="inline-flex items-center text-12 font-bold text-accent">
              모아 보기 <Icon name="chev_r" size={14} />
            </Link>
          </div>
          <div className="flex gap-2.5 overflow-x-auto scrollbar-hide pb-1 pointer-fine:flex-wrap">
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

/** 구역 제목 — 소제목(15)보다 한 단 크게 */
function ZoneTitle({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mt-6 mb-4">
      <h2 className="font-display text-20 text-eye-purple">{title}</h2>
      <p className="mt-0.5 text-12 text-text-light break-keep">{sub}</p>
    </div>
  );
}
