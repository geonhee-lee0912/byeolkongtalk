// lib/reco-utils.ts — 순수 유틸 (클라이언트 번들 안전, Anthropic SDK 미포함)
// lib/reco.ts 에서 re-export 됨. 클라이언트 컴포넌트에서는 이 파일을 직접 import.

export type RecoProduct =
  | "saju:good_days"
  | "saju:nature"
  | "saju:choice"
  | "tarot:relationship_5"
  | "continue"
  | "tarot:clarifier"
  | "extend"
  | "saju:timing"
  | "tarot:feelings";

export const RECO_PRODUCTS: RecoProduct[] = [
  "saju:good_days",
  "saju:nature",
  "saju:choice",
  "tarot:relationship_5",
  "continue",
  "tarot:clarifier",
  "extend",
  "saju:timing",
  "tarot:feelings",
];

/** 결과 카드로 렌더하지 않는 인챗 전용 product — 칩 UI에서만 사용. */
export const INCHAT_ONLY_PRODUCTS: RecoProduct[] = ["tarot:clarifier", "extend", "saju:timing"];

export interface NextReco {
  product: RecoProduct;
  question: string | null;
  hook: string | null;
  source: "marker" | "haiku";
  created_at: string;
}

/** 결과 카드 표시 메타 — 라벨·기본 훅 카피·진입 대상. ctaLabel = 결과 카드 버튼 문구 (없으면 label). */
export const RECO_DISPLAY: Record<
  RecoProduct,
  { label: string; ctaLabel?: string; defaultHook: string; target: "saju" | "tarot" | "continue" | "inchat" | "concern"; sajuProduct?: string; spreadType?: string;
    /** target "concern" 일 때 /concern 으로 넘길 고민 칸 문구(byeolkong:emotion) */ emotionTag?: string;
    /** 대화 속 추천 카드 제목·아이콘(RecoInlineCard) — 없으면 label·반짝 아이콘 */ cardTitle?: string; iconSrc?: string }
> = {
  "saju:good_days": {
    label: "사주 · 좋은 날",
    cardTitle: "사주로 좋은 날 보기",
    iconSrc: "/icons/fortune/good_days.webp",
    ctaLabel: "사주로 더 자세히 보기",
    defaultHook: "궁금했던 '그 날'의 결 — 앞으로 30일 흐름은 좋은 날 상담이 짚어줄 수 있어",
    target: "saju",
    sajuProduct: "good_days",
  },
  "saju:nature": {
    label: "사주 · 타고난 결",
    cardTitle: "사주로 타고난 결 보기",
    iconSrc: "/icons/fortune/nature_self.webp",
    ctaLabel: "사주로 더 자세히 보기",
    defaultHook: "이 고민의 뿌리 — 타고난 흐름은 사주가 더 깊게 봐줄 수 있어",
    target: "saju",
    sajuProduct: "nature",
  },
  "saju:choice": {
    label: "사주 · 선택의 갈림길",
    cardTitle: "사주로 갈림길 보기",
    iconSrc: "/icons/fortune/talent_path.webp",
    ctaLabel: "사주로 더 자세히 보기",
    defaultHook: "그 선택의 결 — 갈림길은 사주 선택 상담이 같이 봐줄 수 있어",
    target: "saju",
    sajuProduct: "choice",
  },
  "tarot:relationship_5": {
    label: "타로 · 관계 스프레드",
    cardTitle: "타로 관계 카드로 보기",
    iconSrc: "/icons/fortune/compat.webp",
    ctaLabel: "타로로 더 자세히 보기",
    defaultHook: "그 사람 마음의 결 — 두 사람 자리를 따로 펼치는 관계 카드가 비춰줄 수 있어",
    target: "tarot",
    spreadType: "relationship_5",
  },
  continue: {
    label: "이 고민 이어가기",
    defaultHook: "오늘 못다 푼 매듭 — 지난 맥락 그대로 이어서 볼 수 있어",
    target: "continue",
  },
  "tarot:clarifier": {
    label: "카드 한 장 더 뽑기",
    defaultHook: "이 대화에서 바로 카드 한 장 더 볼 수 있어",
    target: "inchat",
  },
  extend: {
    label: "별콩이랑 더 얘기하기",
    defaultHook: "대화를 4턴 더 이어갈 수 있어",
    target: "inchat",
  },
  "saju:timing": {
    label: "시기 더 짚기",
    defaultHook: "",
    target: "inchat",
  },
  "tarot:feelings": {
    label: "타로 · 걔 속마음",
    cardTitle: "걔 속마음 타로로 보기",
    ctaLabel: "타로로 보기",
    defaultHook: "그 사람 마음은 카드로 펼쳐 보면 더 잘 보여",
    target: "concern",
    emotionTag: "걔 속마음이 궁금해",
  },
};

/** 대화에 카드·칩으로 붙는가 — 이어가기는 원래 안 붙고, 사주 상담은 종료돼(운영자 11-22) 옛 대화에 남은 마커도 안 붙인다. */
export function isRecoAttachable(product: RecoProduct): boolean {
  const target = RECO_DISPLAY[product].target;
  return target !== "continue" && target !== "saju";
}

/** 응답 본문 내 [RECO:...] 마커 — 표시 전 반드시 strip. */
export const RECO_MARKER_REGEX = /\[RECO:([a-z0-9_:]+)\]/gi;

export function stripRecoMarkers(text: string): string {
  return text.replace(RECO_MARKER_REGEX, "").replace(/\n{3,}/g, "\n\n");
}

/** 첫 유효 마커의 product 반환 (enum 밖 값은 무시). */
export function parseRecoMarker(text: string): RecoProduct | null {
  for (const m of text.matchAll(RECO_MARKER_REGEX)) {
    const v = m[1].toLowerCase();
    if ((RECO_PRODUCTS as string[]).includes(v)) return v as RecoProduct;
  }
  return null;
}

/**
 * 본문 내 **모든** 유효 product 를 등장 순서로, 중복 없이 반환 (enum 밖 값은 무시).
 *
 * ⚠️ RECO 마커 추출은 반드시 이 함수(또는 parseRecoMarker)만 쓸 것. 정규식으로
 * 직접 긁어 `as RecoProduct` 캐스팅하면 LLM 환각 마커가 enum 밖 값으로 새어
 * RECO_DISPLAY[product] === undefined → 결과 화면 전체 크래시
 * (2026-08-02 prod `undefined is not an object (evaluating 'a.label')`, /tarot/reading).
 */
export function parseAllRecoMarkers(text: string): RecoProduct[] {
  const out: RecoProduct[] = [];
  for (const m of text.matchAll(RECO_MARKER_REGEX)) {
    const v = m[1].toLowerCase();
    if ((RECO_PRODUCTS as string[]).includes(v) && !out.includes(v as RecoProduct)) {
      out.push(v as RecoProduct);
    }
  }
  return out;
}
