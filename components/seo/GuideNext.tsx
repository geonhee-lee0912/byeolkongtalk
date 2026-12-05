"use client";

import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/common/Icon";
import { FortuneIcon } from "@/components/fortune/FortuneIcon";
import { FORTUNE_GRADIENTS } from "@/lib/fortune/types";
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
    return <Image src="/icons/fortune/tarot_daily.webp" alt="" width={40} height={40} className="rounded-xl" />;
  if (l.kind === "theme" && l.iconSrc)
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

/** 글 끝 "같이 보면 좋은 것" 2×2 — 다음 글·사주·무료 카드로 이어 준다 */
export default function GuideNext({
  items,
  page,
  slug,
  title = "같이 보면 좋은 것",
}: {
  items: RelatedLink[];
  page: "question" | "card" | "spread" | "free";
  slug: string;
  title?: string;
}) {
  if (items.length === 0) return null;
  return (
    <section className="mt-8">
      <h2 className="text-15 font-bold text-eye-purple mb-2.5">{title}</h2>
      <div className="grid grid-cols-2 gap-2.5">
        {items.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            onClick={() => trackUiEvent("guide_next_clicked", { meta: { kind: l.kind, href: l.href, page, slug } })}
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
