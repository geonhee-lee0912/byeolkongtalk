"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon from "@/components/common/Icon";

/** 판 목록 겉모양 — dates 는 최근 순 */
export default function LegalHistoryList({ title, basePath, dates }: { title: string; basePath: string; dates: string[] }) {
  const router = useRouter();
  return (
    <div className="w-full max-w-md mx-auto px-5 pt-3 pb-16 animate-fade-in">
      <button
        onClick={() => router.back()}
        className="web-only inline-flex items-center gap-1 text-11 font-medium text-text-light hover:text-accent transition-colors mb-2"
      >
        <span aria-hidden>‹</span>
        <span>뒤로</span>
      </button>

      <h1 className="web-only font-display text-28 text-eye-purple text-center mb-4 tracking-wide">{title}</h1>
      <ul className="divide-y divide-lilac-mid/30">
        {dates.map((d) => (
          <li key={d}>
            <Link href={`${basePath}/history/${d}`} className="flex items-center justify-between py-3 text-14 text-text hover:text-accent">
              <span>{d} 시행</span>
              <span aria-hidden className="text-text-light"><Icon name="chev_r" size={14} /></span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
