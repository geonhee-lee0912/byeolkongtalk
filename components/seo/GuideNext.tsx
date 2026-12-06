"use client";

import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/common/Icon";
import { FortuneIcon } from "@/components/fortune/FortuneIcon";
import BadgePill from "@/components/common/BadgePill";
import { FORTUNE_CONFIG, FORTUNE_GRADIENTS } from "@/lib/fortune/types";
import { trackUiEvent } from "@/lib/analytics/ui-events";
import type { RelatedLink } from "@/lib/seo/related";

function LinkIcon({ l }: { l: RelatedLink }) {
  if (l.kind === "fortune" && l.fortuneType)
    return (
      <span className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: FORTUNE_GRADIENTS[l.fortuneType] }}>
        <FortuneIcon type={l.fortuneType} size={34} />
      </span>
    );
  if (l.kind === "free")
    return <Image src={l.iconSrc ?? "/icons/fortune/tarot_daily.webp"} alt="" width={40} height={40} className="rounded-xl bg-lilac-soft" />;
  if ((l.kind === "theme" || l.kind === "question") && l.iconSrc)
    return <Image src={l.iconSrc} alt="" width={40} height={40} className="rounded-xl bg-lilac-soft" />;
  if (l.kind === "card" && l.iconSrc)
    return (
      <span className="relative w-[26px] h-10 rounded-lg overflow-hidden shadow-card">
        <Image src={l.iconSrc} alt="" fill sizes="26px" className="object-cover" />
      </span>
    );
  return (
    <span className="w-10 h-10 rounded-xl bg-lilac-soft flex items-center justify-center text-accent">
      <Icon name={l.kind === "spread" ? "compass" : "bubble"} size={22} />
    </span>
  );
}

/** 칸 딱지 — 글은 어떤 글인지(운영자 12-06) */
const KIND_CHIP: Partial<Record<RelatedLink["kind"], string>> = {
  question: "고민 풀이 글",
  spread: "배열법 설명 글",
  card: "카드 뜻 글",
};

/** 글 끝 "같이 보면 좋은 것" — 다음 글·사주·무료 칸으로 이어 준다. grid = 2×2, list = 가로 카드 줄(글 상세 — 다른 글 2 + 상품 2, 운영자 12-06) */
export default function GuideNext({
  items,
  page,
  slug,
  title = "같이 보면 좋은 것",
  layout = "grid",
}: {
  items: RelatedLink[];
  page: "question" | "card" | "spread" | "free";
  slug: string;
  title?: string;
  layout?: "grid" | "list";
}) {
  if (items.length === 0) return null;
  const track = (l: RelatedLink) => trackUiEvent("guide_next_clicked", { meta: { kind: l.kind, href: l.href, page, slug } });
  if (layout === "list")
    return (
      <section className="mt-8">
        <h2 className="text-15 font-bold text-eye-purple mb-2.5">{title}</h2>
        <div className="flex flex-col gap-2">
          {items.map((l) => {
            // 칸마다 딱지 — 상품은 사주/타로톡 + 결과 화면 카드와 같은 가격 알약, 글은 어떤 글인지(운영자 12-06)
            const isProduct = l.kind === "fortune";
            const conf = l.fortuneType ? FORTUNE_CONFIG[l.fortuneType] : undefined;
            const cost = conf?.cost;
            const chip = isProduct ? (conf?.base === "tarot" ? "타로톡 상품" : "사주 상품") : (KIND_CHIP[l.kind] ?? "글");
            return (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => track(l)}
                className="card flex items-center gap-3 py-3 active:scale-[0.99] transition"
              >
                <span className="shrink-0">
                  <LinkIcon l={l} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-14 font-bold text-eye-purple leading-snug break-keep line-clamp-2">{l.label}</span>
                  <span className="mt-1 flex items-center gap-1.5">
                    <span className={`shrink-0 rounded-sm px-1.5 py-0.5 text-11 font-bold ${isProduct ? "bg-gold-wash text-tone-money-text" : "bg-lilac-soft text-accent"}`}>
                      {chip}
                    </span>
                    {isProduct && cost !== undefined ? (
                      <BadgePill badge={cost === 0 ? "무료" : `별 ${cost}`} />
                    ) : (
                      l.sub && <span className="min-w-0 truncate text-12 text-text-light">{l.sub}</span>
                    )}
                  </span>
                </span>
                <Icon name="chev_r" size={18} className="shrink-0 text-text-light" />
              </Link>
            );
          })}
        </div>
      </section>
    );
  return (
    <section className="mt-8">
      <h2 className="text-15 font-bold text-eye-purple mb-2.5">{title}</h2>
      <div className="grid grid-cols-2 gap-2.5">
        {items.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            onClick={() => track(l)}
            className="card flex flex-col items-center gap-1.5 active:scale-[0.99] transition"
          >
            <LinkIcon l={l} />
            <span className="text-12 font-bold text-eye-purple text-center leading-tight break-keep line-clamp-2">{l.label}</span>
            {l.sub && <span className="text-11 text-text-light">{l.sub}</span>}
          </Link>
        ))}
      </div>
    </section>
  );
}
