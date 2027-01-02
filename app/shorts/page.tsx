// 쇼츠·릴스 프로필 링크 착지 — 본 영상의 분류 칸을 눌러 그 상품으로(설계 2026-12-19-쇼츠-시리즈-안내페이지).
// 로그인·결제는 각 상품 페이지가 받는다. 광고 랜딩(/start)과 섞지 않는다.
import Image from "next/image";
import { WELCOME_BONUS_STARS } from "@/lib/constants";
import { shortsTiles } from "@/lib/shorts/tiles";
import ShortsTiles from "@/components/shorts/ShortsTiles";

// 연도 칸(운세표·연애·재물)의 해가 12월 1일 한국 시간에 넘어가는 것이 빌드 시각에 묶이지 않게
export const revalidate = 3600;

export default function ShortsPage() {
  return (
    <main className="flex flex-1 flex-col items-center py-8 w-full animate-fade-in">
      <div className="w-full max-w-md mx-auto px-5 space-y-6">
        <section className="text-center">
          <Image
            src="/byeolkong-main.png"
            alt="별콩이"
            width={88}
            height={88}
            className="mx-auto rounded-full bg-cream-warm object-cover"
            priority
          />
          <h1 className="mt-4 text-20 font-bold text-eye-purple">쇼츠에서 보고 왔어?</h1>
          <p className="mt-1.5 text-14 text-text-light">본 영상 칸을 눌러줘</p>
        </section>

        <ShortsTiles tiles={shortsTiles(new Date())} />

        <div className="rounded-2xl bg-gold-soft/20 border border-gold/30 p-4">
          <p className="text-14 text-eye-purple leading-relaxed">
            처음 오면 <b>별콩별 {WELCOME_BONUS_STARS}개</b>를 선물로 줘. 무료로 시작하고, 더 깊게 보고 싶으면 충전해서 이어갈 수 있어.
          </p>
        </div>
      </div>
    </main>
  );
}
