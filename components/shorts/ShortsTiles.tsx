"use client";

// 쇼츠 안내 칸 목록 — 누름을 ui_events(shorts_tile_clicked{category})로 남기고, 오늘(한국 시간) 칸에 '오늘' 표시.
// 오늘 표시는 마운트 뒤에만 붙인다 — 서버 렌더(1시간 캐시)와 화면이 어긋나지 않게.
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/common/Icon";
import { trackUiEvent } from "@/lib/analytics/ui-events";
import { kstWeekday, type ShortsTile } from "@/lib/shorts/tiles";

export default function ShortsTiles({ tiles }: { tiles: ShortsTile[] }) {
  const [today, setToday] = useState<number | null>(null);
  useEffect(() => setToday(kstWeekday(new Date())), []);

  return (
    <ul className="space-y-2.5">
      {tiles.map((t) => (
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
              <span className="flex items-center gap-1.5">
                <span className="text-15 font-bold text-eye-purple">{t.name}</span>
                {today === t.day && (
                  <span className="rounded-full bg-gold-soft/30 px-2 py-0.5 text-11 font-bold text-sub-warm">오늘</span>
                )}
              </span>
              <span className="block mt-0.5 text-12 text-text-light leading-snug">{t.blurb}</span>
            </span>
            <span className="shrink-0 flex items-center gap-0.5 text-13 text-text-light">
              {t.dayLabel}
              <Icon name="chev_r" size={16} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
