// 사주 상품 설명 + 구매 — 한 장. 서버 렌더(색인 대상)이고 구매만 클라 섬이다.
import { redirect } from "next/navigation";
import FortuneLandingHero from "@/components/fortune/landing/FortuneLandingHero";
import FortuneLandingSections from "@/components/fortune/landing/FortuneLandingSections";
import FortuneSamplePreview from "@/components/fortune/landing/FortuneSamplePreview";
import LandingBuyBar from "@/components/fortune/landing/LandingBuyBar";
import { FORTUNE_CONFIG, FORTUNE_LENGTH_HINT, fortuneBuyHref, resolveFortuneProductPage } from "@/lib/fortune/types";
import { landingViewFor } from "@/lib/fortune/landing-view";
import { productMetadata, noindexMetadata } from "@/lib/seo/metadata";
import { RELATED_SAJU } from "@/components/upsell/cross-cards";

// 진열 중인 사주 상품만 색인 — 비활성·타로는 noindex. 12월의 지난 판(`?year=`)도 noindex — 주소가 최신 판과 같아
// 따로 잡히면 최신 판과 겨루다 1월에 죽은 결과로 남는다. 알 수 없는 type 은 페이지가 /fortune 으로 되돌리므로
// 여기서는 상위(/fortune) 문구 폴백만 둔다. (옛 layout.tsx 에 있던 것 — 판 고르기에 searchParams 가 필요해 옮겼다)
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ type: string }>;
  searchParams: Promise<{ year?: string | string[] }>;
}) {
  const { type } = await params;
  const cfg = resolveFortuneProductPage(type, (await searchParams).year)?.cfg ?? null;

  if (cfg && cfg.active && cfg.base === "saju" && cfg.type !== "daily" && !cfg.href.includes("?")) {
    const { copy } = landingViewFor(cfg);
    return productMetadata({
      title: cfg.label,
      description: copy.hook.replace(/\n/g, " "),
      path: cfg.href,
    });
  }

  return noindexMetadata({
    title: cfg?.label ?? "별콩 운세",
    description: cfg?.tagline ?? "별콩이가 사주로 흐름을 짚어 리포트 한 장으로 정리해줄게.",
  });
}

export default async function FortuneProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ type: string }>;
  searchParams: Promise<{ year?: string | string[] }>;
}) {
  const { type: raw } = await params;
  // 연도별 판 상품은 날짜에 따라 판이 바뀐다(lib/fortune/yearly.ts) — 주소·?year= 로 판을 고른다.
  const page = resolveFortuneProductPage(raw, (await searchParams).year);
  if (page?.moved) redirect(page.cfg.href);
  const cfg = page?.cfg ?? null;

  // daily 는 전용 페이지, 타로·비활성은 동적 입력 대상이 아니다(기존 가드와 동일 조건).
  if (!cfg || !cfg.active || cfg.base !== "saju" || cfg.type === "daily") redirect("/fortune");

  const type = cfg.type;
  const { key, copy, outline, cardSrc } = landingViewFor(cfg);
  const related = (RELATED_SAJU[type] ?? []).filter((t) => FORTUNE_CONFIG[t]?.active);

  return (
    <main className="flex flex-1 flex-col pb-10 w-full animate-fade-in">
      <FortuneLandingHero
        title={cfg.label}
        hook={copy.hook}
        cardSrc={cardSrc}
        cost={cfg.cost}
        chips={[FORTUNE_LENGTH_HINT[type] ?? "", copy.minutes].filter(Boolean)}
      />

      <FortuneLandingSections
        questions={copy.questions}
        outline={outline}
        lengthHint={FORTUNE_LENGTH_HINT[type]}
        sample={copy.sample}
        samplePreview={<FortuneSamplePreview landingKey={key} />}
        related={related}
      />

      {/* 설명과 사주 고르기를 나눴다 — 고르기는 /fortune/[type]/buy(디자인 다듬기 묶음 4, 운영자 11-15).
          운영에서 상품 페이지를 본 사람 대부분이 옛 위 버튼으로 고르기 칸에 바로 건너갔다 */}
      <LandingBuyBar href={fortuneBuyHref(cfg)} cost={cfg.cost} trackType={type} />
    </main>
  );
}
