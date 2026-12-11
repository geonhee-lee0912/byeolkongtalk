"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/** 판 화면 겉모양 — app/terms/page.tsx 와 같다(web-only 뒤로·제목). 지금 판인지 지난 판인지 머리에 밝힌다 */
export default function LegalHistoryView({
  title,
  date,
  isLive,
  currentHref,
  children,
}: {
  title: string;
  date: string;
  isLive: boolean;
  currentHref: string;
  children: ReactNode;
}) {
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

      <h1 className="web-only font-display text-28 text-eye-purple text-center mb-1 tracking-wide">{title}</h1>
      <div className="text-center mb-4">
        <p className="text-13 font-medium text-text">{date} 시행판</p>
        {isLive ? (
          <p className="text-12 text-text-light mt-1">지금 시행 중인 판이야</p>
        ) : (
          <p className="text-12 text-text-light mt-1">
            지난 판이야.{" "}
            <Link href={currentHref} className="text-accent underline">
              지금 판 보기 →
            </Link>
          </p>
        )}
      </div>
      {children}
    </div>
  );
}
