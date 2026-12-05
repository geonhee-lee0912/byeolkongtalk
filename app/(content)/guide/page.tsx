import Image from "next/image";
import Link from "next/link";
import tagContent from "@/data/seo/tag-content.json";
import spreadContent from "@/data/seo/spread-content.json";
import cardContent from "@/data/seo/card-content.json";
import { contentMetadata } from "@/lib/seo/metadata";
import { QUESTIONS } from "@/lib/seo/questions";
import { buildHubGroups, featuredQuestions } from "@/lib/seo/guide-links";
import Icon from "@/components/common/Icon";

export const metadata = contentMetadata({
  title: "별콩이의 타로 보는 법 — 고민별 타로 배열·무료 오늘의 카드",
  description:
    "재회·속마음·연락운 같은 고민을 타로로 보는 법과 배열법을 별콩이가 정리했어. 오늘의 카드는 가입 없이 무료.",
  path: "/guide",
});

// '지금 많이 찾는' 띠는 글의 featuredUntil 과 오늘을 비교한다 — 정적 페이지라 하루에 한 번 다시 만든다
export const revalidate = 86400;

const THEMES = tagContent as Record<string, { title: string }>;
const SPREADS = spreadContent as Record<string, unknown>;
const CARDS = cardContent as Record<string, unknown>;

// 히어로 그림(900×672)엔 위→아래 바탕색이 구워져 있다 — 원본 가장자리 색을 10% 높이마다 잰 값으로 좌우를 잇고,
// 그림 양끝(글자·캐릭터 없는 14%)만 풀어 경계를 숨긴다. 그림을 바꾸면 이 값도 다시 잴 것.
// design-allow: 그림에 구워진 바탕을 좌우로 잇는 색(장식 그라데이션 아님)
const HERO_BG = "linear-gradient(to bottom, rgb(244 231 253) 0%, rgb(243 232 253) 10%, rgb(241 229 251) 20%, rgb(238 227 250) 30%, rgb(236 223 248) 40%, rgb(231 218 243) 50%, rgb(229 215 240) 60%, rgb(225 208 238) 70%, rgb(220 204 236) 80%, rgb(217 203 235) 90%, rgb(215 200 231) 100%)";
// design-allow: 그림 양끝을 풀어 주는 가림막(색 아님)
const HERO_EDGE = "linear-gradient(to right, transparent, black 14%, black 86%, transparent)";

export default function GuideHome() {
  // 첫 화면 = (지금 많이 찾는) → 무료로 바로 보기 → 고민별로 보기(방 + 그 방의 최신 글 3) → 그 밖의 고민 칩 → 배열법.
  // 검색 손님은 대부분 배열법 페이지로 바로 들어오고 여긴 '다른 글도 있네'로 넘어온 사람이 본다(12-05 검색 조사)
  const { main, minor } = buildHubGroups(THEMES, QUESTIONS);
  const featured = featuredQuestions(QUESTIONS, new Date().toISOString().slice(0, 10));
  const more = [
    { href: "/guide/spreads", title: "배열법 모아 보기", desc: "배열별로 언제·어떻게 펼치는지", show: Object.keys(SPREADS).length > 0 },
    { href: "/guide/tarot-cards", title: "타로 카드 도감", desc: "78장의 의미, 연애 맥락으로", show: Object.keys(CARDS).length > 0 },
  ].filter((h) => h.show);

  return (
    <div>
      {/* 히어로 — 콘텐츠 존의 얼굴. 장식이므로 alt=""(정보는 h1·본문이 전달).
          화면 절반이던 4:3 → 낮은 배너, 그림은 자르지 않고 정비율로 줄여 가운데(디자인 다듬기 묶음 9 ③ H3, 운영자 11-22) */}
      <div className="w-full aspect-[21/10] rounded-2xl overflow-hidden mb-4" style={{ background: HERO_BG }}>
        <div
          className="relative h-full aspect-[900/672] mx-auto"
          style={{ maskImage: HERO_EDGE, WebkitMaskImage: HERO_EDGE }}
        >
          <Image
            src="/guide-hub-hero.webp"
            alt=""
            fill
            sizes="(max-width: 448px) 64vw, 288px"
            className="object-contain"
            aria-hidden
          />
        </div>
      </div>

      {/* 앱에선 앱 머리 '타로 보는 법'과 두 번이라 숨긴다(web-only) — 웹·검색엔 h1 그대로 */}
      <h1 className="web-only mb-1.5 font-display text-22 text-eye-purple">
        별콩이의 타로 보는 법
      </h1>
      <p className="text-13 text-text-light leading-relaxed break-keep">
        고민별로 카드 펼치는 법, 별콩이가 정리해 뒀어.
      </p>

      {featured.length > 0 && (
        <>
          <h2 className="text-15 font-bold text-eye-purple mt-5 mb-2.5">지금 많이 찾는</h2>
          <div className="flex flex-col gap-2.5">
            {featured.map((l) => (
              <Link key={l.href} href={l.href} className="card transition flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-lilac-soft flex items-center justify-center text-accent shrink-0">
                  <Icon name="sparkle" size={20} />
                </span>
                <p className="text-14 font-bold text-eye-purple break-keep">{l.label}</p>
              </Link>
            ))}
          </div>
        </>
      )}

      <h2 className="text-15 font-bold text-eye-purple mt-5 mb-2.5">무료로 바로 보기</h2>
      <Link href="/free/daily-card" className="card transition flex items-center gap-3">
        <Image src="/icons/fortune/tarot_daily.webp" alt="" width={44} height={44} className="rounded-xl shrink-0" aria-hidden />
        <div className="min-w-0">
          <p className="text-14 font-bold text-eye-purple">오늘의 카드</p>
          <p className="text-12 text-text-light mt-0.5">가입 없이 한 장, 무료</p>
        </div>
      </Link>

      <h2 className="text-15 font-bold text-eye-purple mt-6 mb-2.5">고민별로 보기</h2>
      <div className="flex flex-col gap-2.5">
        {main.map((g) => (
          <div key={g.slug} className="card">
            <Link href={`/guide/themes/${g.slug}`} className="flex items-center gap-3">
              {g.iconSrc && (
                <Image src={g.iconSrc} alt="" width={40} height={40} className="rounded-xl bg-lilac-soft shrink-0" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-14 font-bold text-eye-purple">{g.title}</p>
                <p className="text-12 text-text-light mt-0.5 break-keep">{g.sub}</p>
              </div>
              <Icon name="chev_r" size={16} />
            </Link>
            {g.questions.length > 0 && (
              <ul className="mt-2.5 pt-2.5 border-t border-lilac-soft flex flex-col gap-1.5">
                {g.questions.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-13 text-eye-purple/90 hover:text-eye-purple break-keep">
                      · {l.label}
                    </Link>
                  </li>
                ))}
                {g.moreCount > 0 && (
                  <li>
                    <Link href={`/guide/themes/${g.slug}`} className="inline-flex items-center text-12 font-bold text-accent">
                      글 {g.moreCount}편 더 보기 <Icon name="chev_r" size={14} />
                    </Link>
                  </li>
                )}
              </ul>
            )}
          </div>
        ))}
      </div>

      {minor.length > 0 && (
        <>
          <h2 className="text-15 font-bold text-eye-purple mt-6 mb-2.5">그 밖의 고민</h2>
          <div className="flex flex-wrap gap-2">
            {minor.map((c) => (
              <Link
                key={c.slug}
                href={`/guide/themes/${c.slug}`}
                className="flex items-center gap-1.5 rounded-full bg-white shadow-card pl-1.5 pr-3 py-1.5"
              >
                {c.iconSrc && <Image src={c.iconSrc} alt="" width={24} height={24} className="rounded-full" aria-hidden />}
                <span className="text-13 font-bold text-eye-purple">{c.title}</span>
              </Link>
            ))}
          </div>
        </>
      )}

      {more.length > 0 && (
        <>
        <h2 className="text-15 font-bold text-eye-purple mt-6 mb-2.5">배열법으로 보기</h2>
        <div className="flex flex-col gap-2.5">
          {more.map((h) => (
            <Link key={h.href} href={h.href} className="card transition">
              <p className="text-14 font-bold text-eye-purple">{h.title}</p>
              <p className="text-12 text-text-light mt-0.5">{h.desc}</p>
            </Link>
          ))}
        </div>
        </>
      )}
    </div>
  );
}
