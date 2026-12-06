// 별콩 운세 — 대화형(채팅) 아님. 입력 → 한 번에 분석형 리포트 1장.
// 기존 readings 테이블 재사용 (스키마 변경 없음): emotion_tag 에 센티넬로 운세 종류 표시.
// 🔴 연도별 판이 있는 상품(연애·재물·이직 흐름, 연간 사주 분석)은 판마다 꼬리표가 다르다 —
//    꼬리표 → 설정은 FORTUNE_CONFIG[...] 직접 말고 fortuneConfigFromTag/fortuneConfigByKey 로(lib/fortune/yearly.ts).

import {
  FIRST_EDITION_YEAR,
  editionKey,
  isOnSale,
  isYearlyBase,
  latestOnSaleYear,
  laterEditionKeysThrough,
  onSaleYears,
  parseEditionKey,
  type YearlyBase,
} from "./yearly";

export type FortuneType =
  | "daily"
  | "monthly"
  | "saju_full"
  | "saju_2027" // 2027년 사주 분석 — saju_full 과 같은 틀, 기준 연도만 2027
  | "tarot_daily"
  | "tarot_love"
  | "tarot_money"
  | "tarot_career"
  | "tarot_relation"
  | "compat"
  | "compat_social"
  | "good_days"
  // 2026-08-30 신규 15종
  | "nature_self" // 타고난 나
  | "talent_path" // 재능·적성·진로
  | "user_manual" // 나 사용설명서
  | "element_balance" // 오행 밸런스 (시각)
  | "life_full" // 평생 사주·대운 (플래그십)
  | "love_self" // 내 연애 사주
  | "love_year" // N년 나의 연애 흐름 — 연도별 판(꼬리표 2026=love_year, 그 뒤 love_year_YYYY)
  | "marriage" // 결혼운·시기
  | "wealth_vessel" // 재물 그릇
  | "wealth_year" // N년 재물 흐름 — 연도별 판
  | "career_timing" // N년 취업·이직 타이밍 — 연도별 판
  | "fact_bomb" // 팩폭 사주
  | "past_life" // 전생 사주
  | "saju_report_card" // 사주 성적표 (시각)
  | "life_graph"; // 내 인생 그래프 (대운 시각)

export type TarotFortuneType =
  | "tarot_daily"
  | "tarot_love"
  | "tarot_money"
  | "tarot_career"
  | "tarot_relation";

export interface FortuneConfig {
  type: FortuneType;
  label: string;
  emoji: string;
  tagline: string;
  /** 기반 도메인 — readings.consultation_type 에 그대로 들어감 ('saju' | 'tarot') */
  base: "saju" | "tarot";
  /** 별 비용. 0 = 무료 */
  cost: number;
  /** 계정당 평생 누적 무료 횟수. 설정 시 소진 후 paidCost 과금 */
  freeLimit?: number;
  /** 무료 소진 후 회당 비용 */
  paidCost?: number;
  /** readings.emotion_tag 센티넬 — `${PREFIX}${type}` */
  emotionTag: string;
  /** 입력 화면 라우트 */
  href: string;
  /** Phase 1 에서 실제 동작 여부. false 면 랜딩에서 '준비 중' */
  active: boolean;
  /** 연도별 판 상품의 판 연도(lib/fortune/yearly.ts). 그 밖의 상품은 없음. */
  year?: number;
}

/** 사주 단품 16종 가격 — 미끼 가격(2026-10 메뉴판·별경제, 사용자 판단 "본전보다 조금 이득").
 *  가입 선물 15별로 사고 5별이 남는다 → 그 뒤 타로 맛보기(15)는 ₩1,000(5+12) 한 번이면 된다.
 *  궁합(40)·2026 사주(60)·평생(70)은 제외. 스펙 2026-10-05-타로톡-메뉴판-별경제 §3-3. */
export const SAJU_SINGLE_COST = 10;

export const FORTUNE_SENTINEL_PREFIX = "fortune:";

export const FORTUNE_CONFIG: Record<FortuneType, FortuneConfig> = {
  daily: {
    type: "daily",
    label: "오늘의 운세",
    emoji: "",
    tagline: "오늘 하루 흐름을 짚어줄게",
    base: "saju",
    // 전면 무료 — 하루 1회(같은 날 이미 본 리딩 반환, create 라우트 alreadyToday).
    cost: 0,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}daily`,
    href: "/fortune/daily",
    // 은퇴(2026-09-12, 별마루 개편 Phase 2): 유저별 LLM 오늘의 운세 폐지 → 무료는 별마루 룰 버전이
    // 대체(DAU 원가 소멸). 레코드는 유지(Record 무결성·분석 역매핑·어드민·별마루 유료가 프롬프트 공유).
    // /fortune/daily 는 /byeolmaru 로 리다이렉트(별도 Task), create API 는 이 active:false 로 자동 차단.
    active: false,
  },
  monthly: {
    type: "monthly",
    label: "이번달 어떤 일들이?",
    emoji: "",
    tagline: "이번 한 달, 너의 흐름을 미리 짚어줄게",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}monthly`,
    href: "/fortune/monthly",
    active: true,
  },
  saju_full: {
    type: "saju_full",
    label: "2026년 사주 분석",
    emoji: "2️⃣6️⃣",
    tagline: "2026년 한 해의 흐름을 내 사주로 한 장에",
    base: "saju",
    cost: 60,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}saju_full`,
    href: "/fortune/saju_full",
    active: true,
    year: 2026,
  },
  // 2026-11-15 신년운세 시즌. saju_full 과 같은 틀(스키마·결과 화면), 기준 연도만 2027 정미년.
  saju_2027: {
    type: "saju_2027",
    label: "2027년 사주 분석",
    emoji: "",
    tagline: "2027년 한 해의 흐름을 내 사주로 한 장에",
    base: "saju",
    cost: 60,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}saju_2027`,
    href: "/fortune/saju_2027",
    active: true,
    year: 2027,
  },
  // 진열대(FORTUNE_LIST)에서는 제거됨(W1 사주 진열대 재편) — 과거 reading 렌더 + fortuneTypeFromTag
  // 하위호환을 위해 config는 유지. active: false → 직링크 진입 시 /fortune/tarot/[type] 이 notFound() 처리.
  tarot_daily: {
    type: "tarot_daily",
    label: "오늘의 타로",
    emoji: "",
    tagline: "오늘 너에게 오는 한 장의 메시지",
    base: "tarot",
    cost: 0,
    freeLimit: 5,
    paidCost: 5,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}tarot_daily`,
    href: "/fortune/tarot/tarot_daily",
    active: false,
  },
  tarot_love: {
    type: "tarot_love",
    label: "연애운 타로",
    emoji: "",
    tagline: "지금 너의 연애, 카드 세 장으로 풀어볼게",
    base: "tarot",
    cost: 20,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}tarot_love`,
    href: "/fortune/tarot/tarot_love",
    active: false,
  },
  tarot_money: {
    type: "tarot_money",
    label: "금전운 타로",
    emoji: "",
    tagline: "돈의 흐름과 기회를 카드로 짚어줄게",
    base: "tarot",
    cost: 20,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}tarot_money`,
    href: "/fortune/tarot/tarot_money",
    active: false,
  },
  tarot_career: {
    type: "tarot_career",
    label: "직장·진로 타로",
    emoji: "",
    tagline: "일과 진로의 갈림길, 카드가 길을 보여줄게",
    base: "tarot",
    cost: 20,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}tarot_career`,
    href: "/fortune/tarot/tarot_career",
    active: false,
  },
  tarot_relation: {
    type: "tarot_relation",
    label: "인간관계 타로",
    emoji: "",
    tagline: "사람 사이의 거리, 카드로 들여다볼게",
    base: "tarot",
    cost: 20,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}tarot_relation`,
    href: "/fortune/tarot/tarot_relation",
    active: false,
  },
  compat: {
    type: "compat",
    label: "사랑하는 사람과의 궁합 분석",
    emoji: "",
    tagline: "두 사람 사주로 연애·결혼 궁합을 깊이 봐줄게",
    base: "saju",
    cost: 40,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}compat`,
    href: "/fortune/compat",
    active: true,
  },
  compat_social: {
    type: "compat_social",
    label: "인간 관계 궁합 분석",
    emoji: "",
    tagline: "친구·가족·동료, 두 사람 사주로 관계 케미를",
    base: "saju",
    cost: SAJU_SINGLE_COST, // 2026-08-30 35→20(구매 0건 → 진입 상품화) · 2026-10 단품 미끼가 10
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}compat_social`,
    href: "/fortune/compat-social",
    active: true,
  },
  good_days: {
    type: "good_days",
    label: "좋은 날 리포트",
    emoji: "",
    tagline: "앞으로 한 달, 너에게 좋은 날과 조심할 날",
    base: "saju",
    cost: 35,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}good_days`,
    href: "/fortune/good_days",
    // 폐지(2026-09-05, ⑤-b) — config 는 기존 리딩 재열람/Record<FortuneType> 무결성 위해 유지.
    // active:false → 직링크 /fortune/good_days 는 [type]/page.tsx valid 가드가 /fortune 로 리다이렉트.
    active: false,
  },
  nature_self: {
    type: "nature_self",
    label: "타고난 나",
    emoji: "",
    tagline: "내 사주에 새겨진 성격·기질·강점·그림자",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}nature_self`,
    href: "/fortune/nature_self",
    active: true,
  },
  talent_path: {
    type: "talent_path",
    label: "재능·적성·진로",
    emoji: "",
    tagline: "타고난 재능과 어울리는 일의 결",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}talent_path`,
    href: "/fortune/talent_path",
    active: true,
  },
  user_manual: {
    type: "user_manual",
    label: "나 사용설명서",
    emoji: "",
    tagline: "남이 나를 어떻게 대하면 좋은지, 나 취급법",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}user_manual`,
    href: "/fortune/user_manual",
    active: true,
  },
  element_balance: {
    type: "element_balance",
    label: "오행 밸런스",
    emoji: "",
    tagline: "내 기운의 균형과 채우는 법",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}element_balance`,
    href: "/fortune/element_balance",
    active: true,
  },
  life_full: {
    type: "life_full",
    label: "평생 사주·대운",
    emoji: "",
    tagline: "타고난 그릇부터 대운 10년 흐름까지, 인생 전체",
    base: "saju",
    cost: 70, // 2026-10 75→70 — 70칸에 딱 맞게(8주 판매 0)
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}life_full`,
    href: "/fortune/life_full",
    active: true,
  },
  love_self: {
    type: "love_self",
    label: "내 연애 사주",
    emoji: "",
    tagline: "나의 연애 성향과 끌림의 패턴",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}love_self`,
    href: "/fortune/love_self",
    active: true,
  },
  love_year: {
    type: "love_year",
    label: "2026년 나의 연애 흐름",
    emoji: "",
    tagline: "2026년 인연이 오는 시기와 흐름",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}love_year`,
    href: "/fortune/love_year",
    active: true,
    year: 2026,
  },
  marriage: {
    type: "marriage",
    label: "결혼운·시기",
    emoji: "",
    tagline: "결혼 인연의 결과 시기 흐름",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}marriage`,
    href: "/fortune/marriage",
    active: true,
  },
  wealth_vessel: {
    type: "wealth_vessel",
    label: "재물 그릇",
    emoji: "",
    tagline: "타고난 돈그릇과 재물이 드는 결",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}wealth_vessel`,
    href: "/fortune/wealth_vessel",
    active: true,
  },
  wealth_year: {
    type: "wealth_year",
    label: "2026년 재물 흐름",
    emoji: "",
    tagline: "2026년 재물의 기회와 주의 시기",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}wealth_year`,
    href: "/fortune/wealth_year",
    active: true,
    year: 2026,
  },
  career_timing: {
    type: "career_timing",
    label: "2026년 취업·이직 타이밍",
    emoji: "",
    tagline: "2026년 직업운과 도전·이직 좋은 시기",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}career_timing`,
    href: "/fortune/career_timing",
    active: true,
    year: 2026,
  },
  fact_bomb: {
    type: "fact_bomb",
    label: "팩폭 사주",
    emoji: "",
    tagline: "오늘만 솔직하게, 별콩이의 돌직구",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}fact_bomb`,
    href: "/fortune/fact_bomb",
    active: true,
  },
  past_life: {
    type: "past_life",
    label: "전생 사주",
    emoji: "",
    tagline: "넌 전생에 어떤 사람이었을까",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}past_life`,
    href: "/fortune/past_life",
    active: true,
  },
  saju_report_card: {
    type: "saju_report_card",
    label: "사주 성적표",
    emoji: "",
    tagline: "내 인생 항목별 점수표",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}saju_report_card`,
    href: "/fortune/saju_report_card",
    active: true,
  },
  life_graph: {
    type: "life_graph",
    label: "내 인생 그래프",
    emoji: "",
    tagline: "대운으로 그리는 인생 곡선, 최고와 최저",
    base: "saju",
    cost: SAJU_SINGLE_COST,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}life_graph`,
    href: "/fortune/life_graph",
    active: true,
  },
};

/** 진열 순서. 연도별 판 상품은 묶음 키 하나로 적고(saju_full = 연간 사주 분석), 날짜에 따라
 *  fortuneListAt 이 그 자리에 파는 판들을 펼친다(12월엔 다음 해 판 → 올해 판). */
const FORTUNE_LINEUP: FortuneType[] = [
  "compat",
  "compat_social",
  "saju_full",
  "monthly",
  "nature_self",
  "talent_path",
  "user_manual",
  "element_balance",
  "life_full",
  "love_self",
  "love_year",
  "marriage",
  "wealth_vessel",
  "wealth_year",
  "career_timing",
  "fact_bomb",
  "past_life",
  "saju_report_card",
  "life_graph",
];

/** 운세 종류별 타일 그라데이션 — 의미 그룹별 (궁합=핑크·로즈 / 타이밍=골드 / 무료=민트). */
export const FORTUNE_GRADIENTS: Record<FortuneType, string> = {
  daily: "#E4F6E8",
  monthly: "#FFF2D2",
  saju_full: "#FFEAC4",
  saju_2027: "#FFEAC4",
  compat: "#FCE7EE",
  compat_social: "#FBEAF2",
  tarot_daily: "#EFEAF6",
  tarot_love: "#FFEFE3",
  tarot_money: "#FFF8DD",
  tarot_career: "#DEF1EC",
  tarot_relation: "#E4F6E8",
  good_days: "#FFEAC4",
  nature_self: "#EAF3EC",
  talent_path: "#EAF3EC",
  user_manual: "#EAF3EC",
  element_balance: "#EAF3EC",
  life_full: "#EAF3EC",
  love_self: "#FCE7EE",
  love_year: "#FCE7EE",
  marriage: "#FCE7EE",
  wealth_vessel: "#FFF6D8",
  wealth_year: "#FFF6D8",
  career_timing: "#FFF6D8",
  fact_bomb: "#EFE4F8",
  past_life: "#EFE4F8",
  saju_report_card: "#EFE4F8",
  life_graph: "#EFE4F8",
};

/** 운세 종류별 해시태그 (홈 카드 #태그 칩 스타일) */
export const FORTUNE_HASHTAGS: Record<FortuneType, string[]> = {
  daily: ["오늘", "하루흐름", "가볍게"],
  monthly: ["이번달", "한달흐름", "미리보기"],
  saju_full: ["신년사주", "총운", "타고난기질"],
  saju_2027: ["2027신년", "총운", "정미년"],
  compat: ["궁합", "연애", "결혼"],
  compat_social: ["관계궁합", "케미", "친구가족"],
  tarot_daily: ["오늘", "한장", "메시지"],
  tarot_love: ["연애", "썸", "상대마음"],
  tarot_money: ["금전", "기회", "재물운"],
  tarot_career: ["직장", "진로", "이직"],
  tarot_relation: ["인간관계", "거리", "소통"],
  good_days: ["좋은날", "택일", "한달흐름"],
  nature_self: ["타고난성격", "기질", "강점"],
  talent_path: ["재능", "적성", "진로"],
  user_manual: ["취급법", "나사용법", "이해"],
  element_balance: ["오행", "기운균형", "보완"],
  life_full: ["평생사주", "대운", "인생전체"],
  love_self: ["연애성향", "내연애", "끌림"],
  love_year: ["올해연애", "인연시기", "연애운"],
  marriage: ["결혼", "인연", "결혼시기"],
  wealth_vessel: ["재물그릇", "돈복", "재물운"],
  wealth_year: ["올해재물", "금전", "기회"],
  career_timing: ["취업", "이직", "타이밍"],
  fact_bomb: ["팩폭", "돌직구", "솔직"],
  past_life: ["전생", "전생사주", "반전"],
  saju_report_card: ["성적표", "점수", "공유각"],
  life_graph: ["인생그래프", "대운", "곡선"],
};

/** 상품 카드·결과에 노출할 대략 분량 (가성비 가시화). 무료·비활성은 생략. */
export const FORTUNE_LENGTH_HINT: Partial<Record<FortuneType, string>> = {
  monthly: "약 5,000자",
  saju_full: "약 2만 자",
  saju_2027: "약 2만 자",
  compat: "약 8,000자",
  compat_social: "약 6,500자",
  good_days: "약 5,000자",
  nature_self: "약 5,000자",
  talent_path: "약 5,000자",
  user_manual: "약 5,000자",
  element_balance: "약 5,000자",
  life_full: "약 2만 자",
  love_self: "약 5,000자",
  love_year: "약 5,000자",
  marriage: "약 5,000자",
  wealth_vessel: "약 5,000자",
  wealth_year: "약 5,000자",
  career_timing: "약 5,000자",
  fact_bomb: "약 3,000자",
  past_life: "약 3,000자",
  saju_report_card: "약 3,000자",
  life_graph: "약 5,000자",
};

/**
 * 운세 종류별 one-shot 리포트 max_tokens — 분량 차등 (사주분석은 풀 리포트).
 * Sonnet 5 새 토크나이저는 같은 글자가 ~30% 더 많은 토큰이라, 기존 4.6 캡을
 * ×1.3 상향해 동일 분량을 보존(안 그러면 리포트가 짧아지고 [END]/JSON 이 잘림).
 *
 * 🔴 리포트의 SECTION_GUIDE(prompt.ts) 문장 수·필드를 늘리면 여기 캡도 함께 올릴 것.
 * 캡이 자연 생성 길이보다 낮으면 stop_reason=max_tokens 로 JSON 이 잘리고 →
 * parseReportJson 이 절단 객체를 거부(null) → 재시도(같은 캡이라 또 절단) → 리딩 삭제·
 * 환불("compat report parse failed"). 실측·꼬리 확인은 scripts/fortune-length-probe.ts
 * (⚠️TRUNCATED 플래그, 변동폭 크니 여러 번 실행). compat/compat_social 은 Phase A(2026-08-13)
 * 로 소통법·성장 섹션이 추가돼 ~74문장 깊이가 됐는데 캡은 7800 그대로라 verbose 꼬리가
 * 7800 을 넘겨 prod truncation 발생(2026-08-28) → 14000 으로 상향(saju_full 15600 미만 유지).
 *
 * good_days: luna 이관(2026-08-29)으로 산문이 sonnet 대비 ~63% 길어짐(실측 ~4900~5400자, 무증상
 * 절단 위험 — good_days 는 마크다운이라 parseReportJson 이 절단을 못 잡는다) → 6500→8500 여유 상향.
 * 전면 분량·가격 재설계는 별도 브레인스토밍 예정(여긴 luna 안전 마진만).
 */
// 캡 = 절단 방지 상한(목표가 아님, 비용 무관). 실측 출력 대비 ~1.5x 이상 마진(2026-08-30 넉넉하게 재조정).
export const MAX_TOKENS_BY_FORTUNE: Record<FortuneType, number> = {
  daily: 6000, // P6-2: 목표 1,800자(JSON 포함 실측 후 조정). 구 4500(실측 ~2,100 JSON) → 예산 1.25배+헤드룸. 미생성 토큰은 과금 없음.
  monthly: 9000, // 실측 ~4,829
  saju_full: 30000, // 실측 ~20,977 — 경계였던 22,000에서 상향
  saju_2027: 30000, // saju_full 과 같은 틀
  tarot_daily: 4000,
  tarot_love: 7000,
  tarot_money: 7000,
  tarot_career: 7000,
  tarot_relation: 7000,
  compat: 16000, // 실측 ~7,645
  compat_social: 14000, // 실측 ~2,986 (이미 여유)
  good_days: 11000, // 실측 ~5,216
  // 2026-08-30 신규 15종 (넉넉)
  nature_self: 9000,
  talent_path: 9000,
  user_manual: 9000,
  element_balance: 8000,
  life_full: 30000,
  love_self: 9000,
  love_year: 9000,
  marriage: 9000,
  wealth_vessel: 9000,
  wealth_year: 9000,
  career_timing: 9000,
  fact_bomb: 6000,
  past_life: 7000,
  saju_report_card: 6000,
  life_graph: 8000,
};

/** emotion_tag 가 운세 센티넬이면 FortuneType 반환, 아니면 null.
 *  연도별 판 꼬리표(love_year_2027 등)는 그 판의 종류(love_year)를 돌려준다 — 이름은 fortuneConfigFromTag 로. */
export function fortuneTypeFromTag(tag: string | null | undefined): FortuneType | null {
  return fortuneConfigFromTag(tag)?.type ?? null;
}

// 타로 운세 타입별 카드 포지션. cardCount의 단일 진실 원천(length로 카드 수 결정).
export const TAROT_POSITIONS: Record<TarotFortuneType, string[]> = {
  tarot_daily: ["오늘의 메시지"],
  tarot_love: ["나의 마음", "상대의 마음", "관계의 흐름"],
  tarot_money: ["현재 흐름", "장애물", "기회·조언"],
  tarot_career: ["현재 위치", "변화의 기류", "나아갈 길"],
  tarot_relation: ["나", "상대·무리", "관계의 방향"],
};

export function getTarotPositions(type: string): string[] | null {
  return type in TAROT_POSITIONS
    ? TAROT_POSITIONS[type as TarotFortuneType]
    : null;
}

// ── 카테고리(필터 칩) ─────────────────────────────────────────────
// 2탭 사주 운세의 필터 칩 배치. 단일 원천 (spec 2026-08-03-fortune-tab-design).
// 2026-12-06 운영자: 첫 칩 = 연도 칩(연도별 판만), 나머지는 연애·궁합 · 나 · 재미 — '타이밍'·'돈·일' 칩은 없앴다
// (설계 docs/superpowers/specs/2026-12-06-사주탭-연도-칩-design.md).

export type FortuneCategory =
  | "year" // 연도 칩 — 연도별 판만(이름은 '2027년'처럼 진열 시각으로 계산)
  | "love_relation" // 연애·궁합
  | "identity" // 나 (타고난 것 + 재물 그릇 + 이번달 운세)
  | "fun" // 재미·바이럴
  | "free";

/** 모든 FortuneType → 칩 카테고리. 진열 안 하는 tarot_* 는 null. */
export const FORTUNE_CATEGORY: Record<FortuneType, FortuneCategory | null> = {
  compat: "love_relation",
  compat_social: "love_relation",
  saju_full: "year",
  saju_2027: "year",
  monthly: "identity",
  good_days: "identity", // 지금 진열 안 함(FORTUNE_LINEUP 밖) — 다시 걸면 '나'
  daily: "free",
  tarot_daily: null,
  tarot_love: null,
  tarot_money: null,
  tarot_career: null,
  tarot_relation: null,
  nature_self: "identity",
  talent_path: "identity",
  user_manual: "identity",
  element_balance: "identity",
  life_full: "identity",
  love_self: "love_relation",
  love_year: "year",
  marriage: "love_relation",
  wealth_vessel: "identity",
  wealth_year: "year",
  career_timing: "year",
  fact_bomb: "fun",
  past_life: "fun",
  saju_report_card: "fun",
  life_graph: "fun",
};

/** 진열 칩 키 — 순서 = 노출 순서, 맨 앞이 기본 열림. */
const CHIP_KEYS = ["year", "love_relation", "identity", "fun"] as const;
type ChipKey = (typeof CHIP_KEYS)[number];
const CHIP_LABEL: Record<Exclude<ChipKey, "year">, string> = {
  love_relation: "연애·궁합",
  identity: "나",
  fun: "재미",
};

/** 칩 노출 순서·라벨. 연도 칩 이름은 지금 파는 최신 판 연도(12월 1일 한국 시간에 다음 해로). */
export function fortuneChips(now: Date = new Date()): { key: FortuneCategory; label: string }[] {
  return CHIP_KEYS.map((key) => ({
    key,
    label: key === "year" ? `${latestOnSaleYear(now)}년` : CHIP_LABEL[key],
  }));
}

/** 첫 진입 시 활성 칩 — 연도 칩(2027년 상품 판매, 운영자 12-06). */
export const DEFAULT_FORTUNE_CHIP: FortuneCategory = "year";

/** `/fortune?chip=` 값 → 진열 칩. 광고 착지용(사주 광고 = `?chip=fun` — 단품이 전부 10별이라 어느 칸이든 웰컴 별로 바로 산다).
 * URL 은 외부 입력이라 진열 칩 키만 통과 — 없어진 `timing`·`money_work` 포함 그 외는 null(호출부가 기본 칩으로). */
export function parseFortuneChip(v: string | string[] | undefined): FortuneCategory | null {
  if (typeof v !== "string") return null;
  return CHIP_KEYS.find((k) => k === v) ?? null;
}

/** 칩 안에서 맨 끝에 두는 종류. 진열 줄(FORTUNE_LINEUP)은 /start·sitemap 도 쓰니 그대로 두고 칩 안에서만 민다
 *  — 이번달 운세 = '나' 칩 맨 끝(운영자 12-06). */
const CHIP_TAIL: FortuneType[] = ["monthly"];

/** 칩 카테고리에 속한 진열 상품 (진열 순서 보존, CHIP_TAIL 만 맨 끝). */
export function fortuneProductsByCategory(cat: FortuneCategory, now: Date = new Date()): FortuneConfig[] {
  const items = fortuneListAt(now).filter((f) => FORTUNE_CATEGORY[f.type] === cat);
  const tail = (f: FortuneConfig) => (CHIP_TAIL.includes(f.type) ? 1 : 0);
  return items.sort((a, b) => tail(a) - tail(b));
}

/** 연도 칩 진열 — current = 지금 파는 최신 판(12월엔 다음 해), previous = 같이 파는 지난 판(12월만, 접어 둔다). */
export function yearChipProducts(now: Date = new Date()): { current: FortuneConfig[]; previous: FortuneConfig[] } {
  const latest = latestOnSaleYear(now);
  const items = fortuneProductsByCategory("year", now);
  return {
    current: items.filter((f) => f.year === latest),
    previous: items.filter((f) => f.year !== latest),
  };
}

// ── 연도별 판 ─────────────────────────────────────────────────────
// 규칙·꼬리표는 lib/fortune/yearly.ts. 여기는 판 → 설정(이름·소개·주소·꼬리표).

const YEARLY_TEXT: Record<YearlyBase, (y: number) => { label: string; tagline: string }> = {
  love_year: (y) => ({ label: `${y}년 나의 연애 흐름`, tagline: `${y}년 인연이 오는 시기와 흐름` }),
  wealth_year: (y) => ({ label: `${y}년 재물 흐름`, tagline: `${y}년 재물의 기회와 주의 시기` }),
  career_timing: (y) => ({ label: `${y}년 취업·이직 타이밍`, tagline: `${y}년 직업운과 도전·이직 좋은 시기` }),
  saju_full: (y) => ({ label: `${y}년 사주 분석`, tagline: `${y}년 한 해의 흐름을 내 사주로 한 장에` }),
};

/** 판이 쓰는 FortuneType(아이콘·색·지시문 틀 등 종류별 표의 키). 연간 사주 분석 2027판만 따로 있던 종류다. */
export function editionType(base: YearlyBase, year: number): FortuneType {
  return base === "saju_full" && year === 2027 ? "saju_2027" : base;
}

/** 판 하나의 설정.
 *  주소: 연애·재물·이직은 주소 하나(`/fortune/love_year`)가 늘 최신 판이고, 12월의 지난 판만 `?year=` 를 붙인다
 *  (검색 순위가 해마다 쌓이게 — 운영자 12-06). 연간 사주 분석은 판마다 주소가 따로다(saju_full·saju_2027…). */
export function editionConfig(base: YearlyBase, year: number, now: Date = new Date()): FortuneConfig {
  const type = editionType(base, year);
  const key = editionKey(base, year);
  const href =
    base === "saju_full"
      ? `/fortune/${key}`
      : !isOnSale(year, now) || year === latestOnSaleYear(now)
        ? `/fortune/${base}`
        : `/fortune/${base}?year=${year}`;
  return {
    ...FORTUNE_CONFIG[type],
    ...YEARLY_TEXT[base](year),
    // 2026 연간 사주 분석의 '2️⃣6️⃣' 이모지를 다른 해 판이 물려받지 않게(그 해 판만 제 이모지)
    emoji: year === FIRST_EDITION_YEAR ? FORTUNE_CONFIG[type].emoji : "",
    type,
    year,
    emotionTag: `${FORTUNE_SENTINEL_PREFIX}${key}`,
    href,
  };
}

/** 상품 키(emotion_tag 의 `fortune:` 뒤) — 구매 요청의 type 으로 보낸다. 연도별 판은 판 꼬리표. */
export function fortuneProductKey(cfg: FortuneConfig): string {
  return cfg.emotionTag.slice(FORTUNE_SENTINEL_PREFIX.length);
}

/** 사주 고르기(구매) 페이지 주소 — 판 주소에 `?year=` 가 붙어 있으면 그대로 넘긴다. */
export function fortuneBuyHref(cfg: FortuneConfig): string {
  const [path, query] = cfg.href.split("?");
  return query ? `${path}/buy?${query}` : `${path}/buy`;
}

/** 상품 꼬리표(emotion_tag 의 `fortune:` 뒤 · 구매 요청의 type) → 설정. 모르는 키면 null. */
export function fortuneConfigByKey(key: string | null | undefined, now: Date = new Date()): FortuneConfig | null {
  if (typeof key !== "string") return null;
  const ed = parseEditionKey(key);
  if (ed) return editionConfig(ed.base, ed.year, now);
  return Object.prototype.hasOwnProperty.call(FORTUNE_CONFIG, key) ? FORTUNE_CONFIG[key as FortuneType] : null;
}

/** emotion_tag → 설정(판 연도가 붙은 이름 포함). 운세가 아니면 null. 이름을 보여줄 땐 이걸 쓴다. */
export function fortuneConfigFromTag(tag: string | null | undefined): FortuneConfig | null {
  if (!tag || !tag.startsWith(FORTUNE_SENTINEL_PREFIX)) return null;
  return fortuneConfigByKey(tag.slice(FORTUNE_SENTINEL_PREFIX.length));
}

/** 저장된 리딩 제목 — 연도별 판 상품은 판 연도가 붙은 이름('2026년 나의 연애 흐름'), 그 밖엔 저장된 질문 그대로.
 *  옛 2026 리딩은 질문 칸에 '올해 나의 연애 흐름'이 저장돼 있어, 해가 바뀌면 어느 해인지 모른다. */
export function fortuneReadingTitle(tag: string | null | undefined, question: string): string {
  const cfg = fortuneConfigFromTag(tag);
  return cfg?.year != null ? cfg.label : question;
}

/** 이 상품 종류로 지금 사러 갈 설정 — 연도별 판 상품이면 최신 판(추천·같이 보기 카드용). */
export function currentFortuneConfig(type: FortuneType, now: Date = new Date()): FortuneConfig {
  const ed = parseEditionKey(type);
  return ed ? editionConfig(ed.base, latestOnSaleYear(now), now) : FORTUNE_CONFIG[type];
}

/** 상품 설명·고르기 페이지(`/fortune/[type]`)의 주소 → 보여 줄 설정. moved 면 그 설정의 정식 주소로 옮길 것.
 *  - 연애·재물·이직: `/fortune/love_year` 가 늘 최신 판. `?year=` 가 지금 파는 판이면 그 판, 아니면 최신 판.
 *    판 꼬리표 주소(`/fortune/love_year_2027`)로 오면 그 판의 정식 주소로 옮긴다.
 *  - 연간 사주 분석: 판마다 주소. 팔지 않는 판(1월의 지난해 판 등)이면 최신 판 주소로 옮긴다.
 *  그 밖의 상품은 설정 그대로. 모르는 주소면 null. */
export function resolveFortuneProductPage(
  segment: string,
  yearParam: string | string[] | undefined,
  now: Date = new Date()
): { cfg: FortuneConfig; moved?: true } | null {
  const ed = parseEditionKey(segment);
  if (!ed) {
    return Object.prototype.hasOwnProperty.call(FORTUNE_CONFIG, segment)
      ? { cfg: FORTUNE_CONFIG[segment as FortuneType] }
      : null;
  }
  const latest = editionConfig(ed.base, latestOnSaleYear(now), now);
  if (ed.base === "saju_full") {
    return isOnSale(ed.year, now) ? { cfg: editionConfig(ed.base, ed.year, now) } : { cfg: latest, moved: true };
  }
  if (segment !== ed.base) {
    return { cfg: isOnSale(ed.year, now) ? editionConfig(ed.base, ed.year, now) : latest, moved: true };
  }
  const y = typeof yearParam === "string" && /^\d{4}$/.test(yearParam) ? Number(yearParam) : NaN;
  return { cfg: isOnSale(y, now) ? editionConfig(ed.base, y, now) : latest };
}

/** 지금 진열할 상품 — 연도별 판 상품은 파는 판마다 한 칸(12월엔 다음 해 판이 앞). */
export function fortuneListAt(now: Date = new Date()): FortuneConfig[] {
  return FORTUNE_LINEUP.flatMap((t) =>
    isYearlyBase(t) ? onSaleYears(now).map((y) => editionConfig(t, y, now)) : [FORTUNE_CONFIG[t]]
  );
}

/** 지금 이 꼬리표의 상품을 살 수 있나 — 연도별 판은 파는 기간에만. */
export function isFortuneOnSale(cfg: FortuneConfig, now: Date = new Date()): boolean {
  return cfg.year == null || isOnSale(cfg.year, now);
}

/** 어드민 집계가 운세로 셀 꼬리표 전부 — 고정 키 + 2027판부터 지금 파는 판까지. */
export function allFortuneKeys(now: Date = new Date()): string[] {
  return [...new Set([...Object.keys(FORTUNE_CONFIG), ...laterEditionKeysThrough(now)])];
}
