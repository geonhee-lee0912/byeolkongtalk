"use client";

// 쇼츠 안내 칸 목록 — 시리즈 묶음(연애·사주)별로 보여 주고, 누름을 ui_events(shorts_tile_clicked{category})로 남긴다.
import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/common/Icon";
import { trackUiEvent } from "@/lib/analytics/ui-events";
import { SHORTS_GROUP_LABEL, type ShortsGroup, type ShortsTile } from "@/lib/shorts/tiles";

const GROUPS: ShortsGroup[] = ["love", "saju"];

export default function ShortsTiles({ tiles }: { tiles: ShortsTile[] }) {
  return (
    <div className="space-y-5">
      {GROUPS.map((g) => (
        <section key={g}>
          <h2 className="mb-2 px-1 text-13 font-bold text-sub-warm">{SHORTS_GROUP_LABEL[g]}</h2>
          <ul className="space-y-2.5">
            {tiles
              .filter((t) => t.group === g)
              .map((t) => (
                <li key={t.category}>
                  <Link
                    href={t.href}
                    onClick={() => trackUiEvent("shorts_tile_clicked", { meta: { category: t.category } })}
                    className="card flex items-center gap-3"
                  >
                    <span className="w-11 h-11 shrink-0 rounded-xl bg-inner flex items-center justify-center overflow-hidden" aria-hidden>
                      <Image src={t.icon} alt="" width={34} height={34} className="object-contain" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-15 font-bold text-eye-purple">{t.name}</span>
                      <span className="block mt-0.5 text-12 text-text-light leading-snug">{t.blurb}</span>
                    </span>
                    <Icon name="chev_r" size={16} className="shrink-0 text-text-light" />
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
