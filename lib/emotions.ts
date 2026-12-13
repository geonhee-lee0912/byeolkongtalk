// 별콩톡 감정/고민 태그 — v3 (W1 재편: 연애 존 6 + 비연애 4)
import type { SajuProduct } from "@/lib/saju/products";
import { latestOnSaleYear } from "@/lib/fortune/yearly";

export type EmotionTag =
  // 연애 존
  | "걔 속마음이 궁금해"
  | "재회할 수 있을까"
  | "언제 연락 올까, 타이밍이 궁금해"
  | "썸, 이 관계 어떻게 될까"
  | "요즘 우리, 예전 같지 않아"
  | "새로운 인연, 언제쯤 올까"
  // 비연애
  | "진로·방향이 고민이야"
  | "어떤 선택이 맞을지 모르겠어"
  | "직장·학교에서 사람이 어려워"
  | "그냥 별콩이한테 털어놓고 싶어"
  // 연도 고민 — 홈 '연도 운세' 칸에서만 들어온다(스펙 2026-12-06-홈-1단계-2027년-고민 §5)
  | "새해, 나 어떻게 될까";

/** 연도 고민의 저장 키 — 연도를 넣지 않는다(해마다 키가 바뀌면 기록·집계가 갈라진다). 화면 이름은 yearTagLabel. */
export const YEAR_TAG = "새해, 나 어떻게 될까" as const;

/** 연도 고민의 화면 이름 — 사주 연도별 판과 같은 날(12월) 다음 해로 넘어간다 */
export function yearTagLabel(now: Date): string {
  return `${latestOnSaleYear(now)}년, 나 어떻게 될까`;
}

/** 연도 고민 고민 적기의 예시 — 누르면 입력칸이 채워진다(운영자 12-06). 고민 적기 길이 규칙(10~200자) 안 */
export function yearConcernExamples(now: Date): string[] {
  const y = latestOnSaleYear(now);
  return [
    `${y}년 내 연애는 어떻게 흘러갈까?`,
    `${y}년 일·이직 흐름이 궁금해`,
    `${y}년 돈 흐름이 궁금해`,
    `${y}년 한 해 전체 흐름이 궁금해`,
  ];
}

/** 고민 키 → 화면 이름. 연도 고민만 연도를 붙이고, 나머지(옛 태그 포함)는 그대로 */
export function emotionLabel(tag: string, now: Date): string {
  if (tag === YEAR_TAG) return yearTagLabel(now);
  // 화면 이름만 바꾼다 — 저장 키는 그대로(기록·집계가 갈라지지 않게)
  if (tag === "썸, 이 관계 어떻게 될까") return "짝사랑·썸, 이어질까";
  return tag;
}

export interface EmotionOption {
  tag: EmotionTag;
  emoji: string;
  description: string;
  icon: string;
  hashtags: string[];
}

/** 연애 존 (홈 전면) */
export const LOVE_TAGS: EmotionTag[] = [
  "걔 속마음이 궁금해",
  "재회할 수 있을까",
  "언제 연락 올까, 타이밍이 궁금해",
  "썸, 이 관계 어떻게 될까",
  "요즘 우리, 예전 같지 않아",
  "새로운 인연, 언제쯤 올까",
];

/** 비연애 (홈 하단) */
export const OTHER_TAGS: EmotionTag[] = [
  "진로·방향이 고민이야",
  "어떤 선택이 맞을지 모르겠어",
  "직장·학교에서 사람이 어려워",
  "그냥 별콩이한테 털어놓고 싶어",
];

export const EMOTION_OPTIONS: EmotionOption[] = [
  {
    tag: "걔 속마음이 궁금해",
    emoji: "",
    description: "그 사람의 진짜 마음이 궁금할 때",
    icon: "/icons/tag/01.webp",
    hashtags: ["속마음", "상대마음", "짝사랑", "진심"],
  },
  {
    tag: "재회할 수 있을까",
    emoji: "",
    description: "다시 이어질 가능성이 궁금할 때",
    icon: "/icons/tag/02.webp",
    hashtags: ["재회", "이별", "전연인", "미련"],
  },
  {
    tag: "언제 연락 올까, 타이밍이 궁금해",
    emoji: "",
    description: "연락을 기다리는 마음이 초조할 때",
    icon: "/icons/tag/03.webp",
    hashtags: ["연락", "타이밍", "기다림", "먼저연락"],
  },
  {
    tag: "썸, 이 관계 어떻게 될까",
    emoji: "",
    description: "시작될 듯 말 듯한 사이일 때",
    icon: "/icons/tag/04.webp",
    hashtags: ["썸", "밀당", "관계방향", "새인연"],
  },
  {
    tag: "요즘 우리, 예전 같지 않아",
    emoji: "",
    description: "연애 중 고민이 마음에 남을 때",
    icon: "/icons/tag/05.webp",
    hashtags: ["권태", "연애중", "갈등", "식은마음"],
  },
  {
    tag: "새로운 인연, 언제쯤 올까",
    emoji: "",
    description: "다가올 인연이 궁금할 때",
    icon: "/icons/tag/06.webp",
    hashtags: ["새인연", "솔로", "연애운", "준비"],
  },
  {
    tag: "진로·방향이 고민이야",
    emoji: "",
    description: "앞으로의 방향이 고민될 때",
    icon: "/icons/tag/07.webp",
    hashtags: ["진로", "방향", "일", "미래"],
  },
  {
    tag: "어떤 선택이 맞을지 모르겠어",
    emoji: "",
    description: "선택지 사이에서 고민될 때",
    icon: "/icons/tag/08.webp",
    hashtags: ["선택", "결정", "갈림길", "고민"],
  },
  {
    tag: "직장·학교에서 사람이 어려워",
    emoji: "",
    description: "직장·학교 사람 관계가 어려울 때",
    icon: "/icons/tag/09.webp",
    hashtags: ["동료", "친구", "상사", "인간관계"],
  },
  {
    tag: "그냥 별콩이한테 털어놓고 싶어",
    emoji: "",
    description: "마음을 편하게 이야기하고 싶을 때",
    icon: "/icons/tag/10.webp",
    hashtags: ["자유 주제"],
  },
  {
    tag: YEAR_TAG,
    emoji: "",
    description: "새해 흐름을 카드로 미리 봐",
    icon: "/icons/fortune/saju_2027.webp",
    hashtags: ["새해운세", "올해흐름", "한해운세"],
  },
];

/** 고민 고르기 목록(/start 등) — 연애·다른 고민만. 연도 고민은 홈 연도 칸에서만 들어온다 */
export const CONCERN_LIST_OPTIONS: EmotionOption[] = EMOTION_OPTIONS.filter(
  (o) => LOVE_TAGS.includes(o.tag) || OTHER_TAGS.includes(o.tag)
);

/** 아이콘 타일 그라데이션 — 의미 그룹별 색 (연애=따뜻한 핑크·로즈·피치 / 비연애 고민=차분한 블루·페리윙클). */
export const EMOTION_GRADIENTS: Record<EmotionTag, string> = {
  // 구역마다 한 색(디자인 다듬기 ② 홈, 운영자 A안 11-12) — 한 구역 안에서 색을 번갈아 쓰지 않는다
  // 연애 존 — 분홍
  "걔 속마음이 궁금해":           "#FCE7EE",
  "재회할 수 있을까":             "#FCE7EE",
  "언제 연락 올까, 타이밍이 궁금해": "#FCE7EE",
  "썸, 이 관계 어떻게 될까":       "#FCE7EE",
  "요즘 우리, 예전 같지 않아":     "#FCE7EE",
  "새로운 인연, 언제쯤 올까":      "#FCE7EE",
  // 비연애 고민 — 하늘
  "진로·방향이 고민이야":          "#E3F1FA",
  "어떤 선택이 맞을지 모르겠어":    "#E3F1FA",
  "직장·학교에서 사람이 어려워":    "#E3F1FA",
  "그냥 별콩이한테 털어놓고 싶어":  "#E3F1FA",
  // 연도 고민 — 금빛(홈 연도 칸 배너와 같은 결)
  "새해, 나 어떻게 될까":          "#F6E7C4",
};

/** 2열 그리드 등 좁은 공간용 짧은 라벨 (없으면 tag 사용). tag 자체는 DB·로직용이라 불변. */
export const EMOTION_SHORT_LABELS: Partial<Record<EmotionTag, string>> = {
  "언제 연락 올까, 타이밍이 궁금해": "언제 연락 올까",
  "썸, 이 관계 어떻게 될까": "썸, 어떻게 될까",
  "요즘 우리, 예전 같지 않아": "예전 같지 않아",
  "새로운 인연, 언제쯤 올까": "새로운 인연",
  "진로·방향이 고민이야": "진로·방향",
  "어떤 선택이 맞을지 모르겠어": "양자택일",
  "직장·학교에서 사람이 어려워": "직장·학교 관계",
  "그냥 별콩이한테 털어놓고 싶어": "그냥 털어놓기",
};

/** 구 태그(v2) → 새 태그. 과거 reading 렌더 + 구 딥링크 하위호환용. */
export const LEGACY_EMOTION_TAGS: Record<string, EmotionTag> = {
  "그 사람 마음이 궁금해": "걔 속마음이 궁금해",
  "관계 때문에 마음이 쓰여": "직장·학교에서 사람이 어려워",
  "내 앞날의 방향이 궁금해": "진로·방향이 고민이야",
  "요즘 하는 일이 버거워": "진로·방향이 고민이야",
  "요즘 내 흐름이 궁금해": "그냥 별콩이한테 털어놓고 싶어",
  "좋은 신호인지 확인하고 싶어": "그냥 별콩이한테 털어놓고 싶어",
  "새로운 시작이 기대돼": "어떤 선택이 맞을지 모르겠어",
  "잘하고 있는지 듣고 싶어": "그냥 별콩이한테 털어놓고 싶어",
};

/** 임의 문자열(구 태그 포함)을 현행 태그로 정규화. 못 찾으면 null. */
export function normalizeEmotionTag(raw: string | null | undefined): EmotionTag | null {
  if (!raw) return null;
  if (EMOTION_OPTIONS.some((o) => o.tag === raw)) return raw as EmotionTag;
  return LEGACY_EMOTION_TAGS[raw] ?? null;
}

export type ConsultationType = "saju" | "tarot";

/** /concern → /tarot 분기용 sessionStorage payload (사주 상담 폐쇄 후에도 타입은 유지) */
export interface PendingConsultation {
  emotion: EmotionTag;
  concern: string;
  type?: ConsultationType;
  sajuProduct?: SajuProduct;
}

export const PENDING_KEY = "byeolkong:pending_consultation";
