// 사주 상품 — 사주 고르기 페이지. 설명 페이지(/fortune/[type])의 아래 고정 버튼으로 온다
// (디자인 다듬기 묶음 4 페이지 나누기, 운영자 11-15 — 설명과 고르기가 한 페이지에 섞여 있던 것을 나눴다.
// 운영에서 상품 페이지를 본 사람 대부분이 위 버튼으로 고르기 칸에 바로 건너갔다).
// 맨 위에 고르는 상품 한 줄, 그 아래 '누구 사주로 볼까' + 구매 칸.
import { redirect } from "next/navigation";
import PurchaseReachedBeacon from "@/components/fortune/landing/PurchaseReachedBeacon";
import BuyProductRow from "@/components/fortune/landing/BuyProductRow";
import FortunePurchasePanel from "@/components/fortune/FortunePurchasePanel";
import { fortuneBuyHref, resolveFortuneProductPage } from "@/lib/fortune/types";
import { noindexMetadata, TITLE_TEMPLATE } from "@/lib/seo/metadata";

// 사주 고르기 페이지 메타 — 검색에 안 나오게(설명 페이지 /fortune/[type] 가 색인 대상). 디자인 다듬기 묶음 4 페이지 나누기, 운영자 11-15.
// 페이지에 둔다(옛 layout.tsx) — 12월의 지난 판(`?year=`) 이름을 제목에 쓰려면 searchParams 가 필요하다.
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ type: string }>;
  searchParams: Promise<{ year?: string | string[] }>;
}) {
  const { type } = await params;
  const cfg = resolveFortuneProductPage(type, (await searchParams).year)?.cfg ?? null;
  return noindexMetadata({
    title: { absolute: TITLE_TEMPLATE.replace("%s", cfg ? `${cfg.label} 사주 고르기` : "사주 고르기") },
    description: "누구 사주로 볼지 골라줘.",
  });
}

export default async function FortuneBuyPage({
  params,
  searchParams,
}: {
  params: Promise<{ type: string }>;
  searchParams: Promise<{ year?: string | string[] }>;
}) {
  const { type: raw } = await params;
  // 설명 페이지와 같은 판 고르기 — 옮겨 갈 땐 그 판의 고르기 페이지로.
  const page = resolveFortuneProductPage(raw, (await searchParams).year);
  if (page?.moved) redirect(fortuneBuyHref(page.cfg));
  const cfg = page?.cfg ?? null;
  // 설명 페이지와 같은 가드 — daily·타로·비활성은 사주 고르기 대상이 아니다
  if (!cfg || !cfg.active || cfg.base !== "saju" || cfg.type === "daily") redirect("/fortune");

  const type = cfg.type;

  return (
    <main className="flex flex-1 flex-col pb-10 has-[.cta-dock]:pb-0 w-full animate-fade-in">
      <BuyProductRow type={type} cfg={cfg} />

      <div id="buy" className="w-full max-w-md mx-auto px-5 mt-6">
        <PurchaseReachedBeacon type={type} />
        <h1 className="text-15 font-bold text-eye-purple mb-4">누구 사주로 볼까</h1>
      </div>
      <FortunePurchasePanel cfg={cfg} />
    </main>
  );
}
