// 홈 히어로 캐러셀 카드 인벤토리 + 관객별 노출 정책 (순수 로직 · 테스트 대상).
// React·이미지 의존 없음 — HeroCarousel.tsx 가 이걸 소비한다.

import { kstYearMonth, latestOnSaleYear } from "@/lib/fortune/yearly";
import { REFERRAL_INVITEE_STARS, REFERRAL_INVITER_STARS, WELCOME_BONUS_STARS } from "@/lib/constants";

export type Audience = "anon" | "new" | "returning";

export type Card = {
  id: string;
  img: string;
  title: string;
  desc: string;
  cta: string;
  href: string;
  anonHref?: string; // 비로그인에겐 이 주소(로그인을 먼저 거쳐야 하는 장)
  audiences: Audience[]; // 이 카드를 보여줄 관객
};

// 마이 탭 '친구 초대' 칸(components/mypage/InviteFriends.tsx 의 id) — 비로그인은 로그인 뒤 여기로 돌아온다
const INVITE_SPOT = "/mypage#invite";

// 08-02 통합 IA: 소개·첫충전·궁합·설문. (연애 상담 "pass" 카드는 2026-09-06, 연애 시뮬 "sim" 카드는
//  2026-11-21 우리 사이·시뮬 서비스 종료로 뺐다.)
// audiences 규칙: 비로그인엔 구매유인(charge)·보상노동(survey) 숨김 / 기존 유저엔 intro("처음이지?") 숨김.
// 친구 초대(12-20 운영자): 모든 관객 맨 앞(계절 장보다도 앞 — visibleCards). 별 개수는 설정값에서.
export const CARDS: Card[] = [
  {
    id: "invite",
    img: "/carousel/invite.webp",
    title: `친구 초대하면 별 ${REFERRAL_INVITER_STARS}개`,
    desc: `가입한 친구도 별 ${WELCOME_BONUS_STARS + REFERRAL_INVITEE_STARS}개를 받아요`,
    cta: "초대하기",
    href: INVITE_SPOT,
    anonHref: `/login?next=${encodeURIComponent(INVITE_SPOT)}`,
    audiences: ["anon", "new", "returning"],
  },
  { id: "intro", img: "/carousel/intro.webp", title: "별콩이는 처음이지?", desc: "타로와 사주로 마음의 흐름을 읽어줄게", cta: "사용법 보기", href: "/how-to-use", audiences: ["anon", "new"] },
  { id: "charge", img: "/carousel/charge.webp", title: "첫 충전엔 20% 더", desc: "지금 충전하면 별을 더 얹어줘", cta: "충전하기", href: "/shop", audiences: ["new", "returning"] },
  { id: "gonghap", img: "/carousel/gonghap.webp", title: "우리의 사주 궁합은?", desc: "두 사람 생년월일로 보는 인연", cta: "궁합 보기", href: "/fortune/compat", audiences: ["anon", "new", "returning"] },
  { id: "survey", img: "/carousel/survey.webp", title: "별콩톡 설문조사", desc: "내 이야기를 들려주면 별콩별을 줄게", cta: "참여하기", href: "/survey", audiences: ["new", "returning"] },
];

// 관객 판정: 로그인 안 했으면 anon(이력 무관), 로그인했는데 이력 판정 불가면 null(로딩 기본값), 아니면 이력 유무로 new/returning.
export function resolveAudience(loggedIn: boolean, hasReadings: boolean | null): Audience | null {
  if (!loggedIn) return "anon";
  if (hasReadings === null) return null;
  return hasReadings ? "returning" : "new";
}

// 12·1월(KST)에만 맨 앞에 서는 2027 사주 장 — 모든 관객. 연도 판이 바뀌는 때와 같은 달(lib/fortune/yearly).
// 그림(saju_2027)·글이 2027년 판이라 최신 판이 2027년일 때만(2026-12 · 2027-01). 다음 해 판은 그림을 새로 만들 때 넣는다
export function seasonalCards(now: Date): Card[] {
  const { month } = kstYearMonth(now);
  if (month !== 12 && month !== 1) return [];
  if (latestOnSaleYear(now) !== 2027) return [];
  return [
    {
      id: "year_saju",
      img: "/fortune/card/saju_2027.webp",
      title: "2027년, 나 어떻게 될까",
      desc: "사주로 미리 보는 내 한 해",
      cta: "미리 보기",
      href: "/fortune?chip=year",
      audiences: ["anon", "new", "returning"],
    },
  ];
}

// 관객별 노출 카드. null(로딩 중)이면 전체를 보여준다(기존 동작 유지 — 판정 전 깜빡임 최소화).
// 순서: 친구 초대 → 계절 장 → 나머지(12-20 운영자 — 초대 장을 계절 장보다도 앞).
export function visibleCards(audience: Audience | null, now: Date | null): Card[] {
  const shown = audience === null ? CARDS : CARDS.filter((c) => c.audiences.includes(audience));
  const base = audience === "anon" ? shown.map((c) => (c.anonHref ? { ...c, href: c.anonHref } : c)) : shown;
  // now 가 null 이면(마운트 전) 계절 장 없이 — 빌드한 날과 방문한 날이 달라도 서버 HTML 과 첫 렌더가 같다
  const lead = base.filter((c) => c.id === "invite");
  return [...lead, ...(now ? seasonalCards(now) : []), ...base.filter((c) => c.id !== "invite")];
}
