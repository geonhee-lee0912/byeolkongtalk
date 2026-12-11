"use client";

import { useRouter } from "next/navigation";
import TermsBody from "@/components/legal/TermsBody";
import Link from "next/link";

export default function TermsPage() {
  const router = useRouter();
  return (
    <div className="w-full max-w-md mx-auto px-5 pt-3 pb-16 animate-fade-in">
      {/* 앱에선 앱 헤더(‹ + 제목)와 겹쳐 뒤로 버튼·제목을 숨긴다(web-only) */}
      <button
        onClick={() => router.back()}
        className="web-only inline-flex items-center gap-1 text-11 font-medium text-text-light hover:text-accent transition-colors mb-2"
      >
        <ArrowLeft />
        <span>뒤로</span>
      </button>

      <h1 className="web-only font-display text-28 text-eye-purple text-center mb-1 tracking-wide">
        이용약관
      </h1>
      <TermsBody />
      <p className="text-center mt-6">
        <Link href="/terms/history" className="text-11 text-text-light hover:text-accent underline">
          판별로 보기
        </Link>
      </p>
    </div>
  );
}

function ArrowLeft() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <polyline points="11.5 3 5 9 11.5 15" />
    </svg>
  );
}
