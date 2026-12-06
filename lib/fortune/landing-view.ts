// 상품 설명 페이지가 보여 줄 카피·목차·카드 그림 — 연도별 판이면 판 연도에 맞춘다.
// 설명 페이지(app/fortune/[type]/page.tsx)와 그 메타(layout.tsx)가 같이 읽는다.
import { FORTUNE_LANDING, type FortuneLanding } from "@/data/fortune/landing";
import { fortuneOutline, sajuYearOutline, type LandingKey } from "./outline";
import { fortuneArtKey, fortuneCardSrc } from "./hero";
import { FIRST_EDITION_YEAR, isYearlyBase } from "./yearly";
import type { FortuneConfig } from "./types";

export interface LandingView {
  key: LandingKey;
  copy: FortuneLanding;
  outline: string[];
  cardSrc: string | null;
}

export function landingViewFor(cfg: FortuneConfig): LandingView {
  const key = cfg.type as LandingKey;
  const base = FORTUNE_LANDING[key];
  const year = cfg.year;
  if (year == null) return { key, copy: base, outline: fortuneOutline(key), cardSrc: fortuneCardSrc(key) };

  // 연간 사주 분석 — 2026·2027 판은 전용 카피·그림이 있다. 그 뒤 해(자동 판)는 2027 카피의 연도만 바꾸고,
  // 발췌는 해 간지를 말하지 않는 2026 발췌를 쓴다(2027 발췌는 '정미년' 기운을 말한다). 그림은 그 해 띠 그림(없으면 카드 없음).
  if (cfg.type === "saju_full" && year !== FIRST_EDITION_YEAR) {
    const tpl = FORTUNE_LANDING.saju_2027;
    return {
      key,
      copy: {
        ...tpl,
        hook: tpl.hook.replaceAll("2027년", `${year}년`),
        sample: FORTUNE_LANDING.saju_full.sample,
      },
      outline: sajuYearOutline(year),
      cardSrc: fortuneCardSrc(fortuneArtKey("saju_full", year)),
    };
  }
  if (cfg.type === "saju_full" || cfg.type === "saju_2027") {
    return { key, copy: base, outline: fortuneOutline(key), cardSrc: fortuneCardSrc(key) };
  }

  // 연애·재물·이직 — 카피의 '올해'를 판 연도로(12월엔 다음 해 판이 맨 앞이라 '올해'가 어느 해인지 흐려진다).
  // 리포트 목차의 '올해'는 리포트 안 제목 그대로라 두고(지시문이 '올해 = 판 연도'로 못박는다).
  const y = (s: string) => s.replaceAll("올해", `${year}년`);
  return {
    key,
    copy: isYearlyBase(key)
      ? { ...base, hook: y(base.hook), questions: base.questions.map(y), sample: base.sample && y(base.sample) }
      : base,
    outline: fortuneOutline(key),
    cardSrc: fortuneCardSrc(key),
  };
}
