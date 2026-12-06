import Link from "next/link";
import Icon from "@/components/common/Icon";
import { FortuneIcon } from "@/components/fortune/FortuneIcon";
import { FORTUNE_CONFIG, type FortuneType } from "@/lib/fortune/types";

/** 이어지는 사주 상품 카드 — 아이콘·'사주' 알약·이름·한 줄 소개 */
export default function ProductCards({ types }: { types: FortuneType[] }) {
  if (types.length === 0) return null;
  return (
    <div className="flex flex-col gap-2.5">
      {types.map((t) => {
        const c = FORTUNE_CONFIG[t];
        return (
          <Link key={t} href={c.href} className="card transition flex items-center gap-3">
            <FortuneIcon type={t} size={52} className="shrink-0 rounded-xl bg-inner object-contain" />
            <span className="min-w-0 flex-1">
              <span className="inline-block rounded-full bg-lilac-soft px-2 py-0.5 text-11 font-bold text-accent">사주</span>
              <span className="mt-1 block text-14 font-bold text-eye-purple break-keep">{c.label}</span>
              <span className="mt-0.5 block text-12 text-text-light break-keep">{c.tagline}</span>
            </span>
            <Icon name="chev_r" size={16} className="text-text-light" />
          </Link>
        );
      })}
    </div>
  );
}
