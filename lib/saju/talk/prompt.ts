// 사주톡 프롬프트 동적 블록 — 고민 칸·깊이·상담 차례·재료·첫 풀이 분량·시기 더 짚기 지시.
// 간지는 한자 + 오행으로만 넣는다(한글 간지 두 글자는 욕설로 읽히는 조합이 있고, 별콩이가 따라 쓴다).
// 페르소나 설계(2026-12-13) '첫 풀이 순서·분량'·'다시 쓰는 사람'·'"더 보고 싶다" 경로'.
import type { SajuResult } from "../calc.ts";
import { BRANCH_ELEMENT, STEM_ELEMENT } from "../pairing.ts";
import { formatTalkMaterial, type TalkMaterial } from "./material.ts";
import { timingOfferGuide } from "./offer.ts";
import { sajuYearTitle } from "./entry.ts";
import { depthLabel, talkFirstAnswerRange, type SajuTalkConcern, type SajuTalkDepth } from "./types.ts";
import type { SajuTalkPromptVisit } from "./visit.ts";

export interface SajuTalkPromptInput {
  concern: SajuTalkConcern;
  depth: SajuTalkDepth;
  /** 채팅 라우트가 지난 상담을 읽어 만든 차례(visitForPrompt) */
  visit: SajuTalkPromptVisit;
  material: TalkMaterial;
  names: { self: string; partner?: string };
  /** 서버가 고른 시기 더 짚기 제안 후보 턴(isTimingOfferCandidate) */
  timingOfferCandidate: boolean;
  /** 시기 더 짚기를 산 직후 첫 턴 */
  timingJustOpened: boolean;
  /** 상담을 만든 날의 일진(한자 두 글자) */
  todayPillarHanja: string;
  /** 상담을 만든 날의 월건(한자 두 글자) */
  thisMonthPillarHanja: string;
  /** 머리줄 고민 이름(talkConcernLabel) — 없으면 고정 이름 */
  concernLabel?: string;
}

const CONCERN_LABEL: Record<SajuTalkConcern, string> = {
  love: "인연·결혼",
  partner: "그 사람이랑 나",
  work: "일·진로·시험",
  year: "올해·내년",
  free: "직접 쓴 고민",
};

/** 머리줄 고민 이름 — 올해·내년 칸은 손님이 본 칸 이름대로(12·1월엔 '2027년', 재료의 해와 같다). 상담을 만든 날 기준 */
export function talkConcernLabel(concern: SajuTalkConcern, createdAt: Date): string {
  return concern === "year" ? sajuYearTitle(createdAt).replace(/ 흐름$/, "") : CONCERN_LABEL[concern];
}

// 한자 간지 → "천간 오행·지지 오행"
const STEM_HANJA_ELEMENT: Record<string, string> = {
  甲: "목", 乙: "목", 丙: "화", 丁: "화", 戊: "토", 己: "토", 庚: "금", 辛: "금", 壬: "수", 癸: "수",
};
const BRANCH_HANJA_ELEMENT: Record<string, string> = {
  子: "수", 丑: "토", 寅: "목", 卯: "목", 辰: "토", 巳: "화", 午: "화", 未: "토", 申: "금", 酉: "금", 戌: "토", 亥: "수",
};
function hanjaWithElement(hanja: string): string {
  const s = STEM_HANJA_ELEMENT[hanja[0]];
  const b = BRANCH_HANJA_ELEMENT[hanja[1]];
  return s && b ? `${hanja} ${s}·${b}` : hanja;
}

const GENDER_LABEL: Record<string, string> = { male: "남", female: "여", other: "기타" };

/** 사주판 — 한자 + 오행만. 시간을 모르면 시주 줄을 넣지 않는다(오행 개수·음양 개수도 시주가 섞여 있어 넣지 않는다) */
export function formatTalkSajuBoard(saju: SajuResult, selfName: string): string {
  const p = saju.pillars;
  const line = (label: string, x: { stem: string; branch: string; hanja: string }) =>
    `  - ${label}: ${x.hanja} ${STEM_ELEMENT[x.stem]}·${BRANCH_ELEMENT[x.branch]}`;
  const out = [
    `[사주판 — ${selfName}]`,
    line("연주", p.year),
    line("월주", p.month),
    `${line("일주", p.day)} ★ 일간 = ${p.day.hanja[0]} (${saju.dayElement})`,
  ];
  if (saju.input.hourKnown) out.push(line("시주", p.hour));
  else out.push("  - 태어난 시간 모름 — 시주는 보지 않는다(지어내지 말 것)");
  out.push(`  - 성별: ${GENDER_LABEL[saju.input.gender] ?? saju.input.gender}`);
  return out.join("\n");
}

function visitBlock(i: SajuTalkPromptInput): string {
  const { visit: v, names } = i;
  const lines: string[] = [];
  if (v.kind === "same") {
    lines.push(
      "[이번 상담 차례: 같은 고민 다시]",
      `[지난 고민 한 줄: ${v.prevQuestion ?? "(기록 없음)"}]`,
      `[지난 마무리 한 줄: ${v.prevClosing ?? "(기록 없음)"}]`,
      `- 사람 소개는 넣지 마(한 문장 상기도 X). 지난 고민을 한 줄로 짚고("지난번엔 ~ 얘기했었지") 그 사이 바뀐 기운이 이 고민의 자리와 어떻게 만나는지로 바로 넘어가. 첫 풀이 끝 되묻기에선 그 뒤로 달라진 것을 물어.`,
      v.sameMonth
        ? `- 이번 달 기운이 지난번과 같으니 오늘의 두 글자를 바뀐 재료로: ${hanjaWithElement(i.todayPillarHanja)}`
        : `- 지난번과 달라진 이번 달 기운: ${hanjaWithElement(i.thisMonthPillarHanja)}`,
    );
  } else if (v.kind === "other") {
    lines.push(
      "[이번 상담 차례: 다른 고민]",
      `- 사람 소개는 넣지 마(한 문장 상기도 X). "이번엔 ○○ 자리를 볼게" 한 줄로 이 고민의 자리에 바로 들어가.`,
    );
  } else {
    lines.push(
      "[이번 상담 차례: 처음]",
      `- 사람 자리: ${names.self}의 일간 한 단락 — 강점·기질 먼저, 그림자는 짧게.`,
    );
  }
  if (!v.subjectIsSelf) {
    lines.push(`- 이 사주판은 손님 본인이 아니라 ${names.self}의 것이야 — 누구의 사주판인지 분명히 말해.`);
  }
  return lines.join("\n");
}

const STEP_NO = ["①", "②", "③", "④", "⑤", "⑥", "⑦"];

function firstTurnBlock(i: SajuTalkPromptInput): string {
  const { min, max } = talkFirstAnswerRange(i.depth);
  const m = i.material;
  const steps = [
    "직접 질문이면 첫 문장 = 방향 답(머리말 없이), 아니면 관찰형 훅이 첫 문장",
    "사람 자리 — 위 [이번 상담 차례]대로",
    "[이 고민에서 볼 자리] 2곳",
  ];
  if (i.depth !== "light" && m.timing.length) steps.push("[시기] — '언제'의 답");
  if (i.depth === "deep" && m.deepTitle && m.deep.length) steps.push(`[깊은 판: ${m.deepTitle}]`);
  steps.push("종합 — 소신 있는 답", "마무리는 「이번 턴 신호」대로(첫 풀이는 §턴 마무리 ①)");
  return [
    "",
    "",
    "## 첫 풀이 (이번 턴)",
    "",
    `[첫 풀이 분량] ${min.toLocaleString("ko-KR")}~${max.toLocaleString("ko-KR")}자 (마커 제외) — 밀도로 채우고 같은 말 늘리기 금지.`,
    `[첫 풀이 순서] ${steps.map((s, n) => `${STEP_NO[n]} ${s}`).join(" → ")}`,
  ].join("\n");
}

const JUST_OPENED_GUIDE = `\n\n## 이번 턴: 시기 더 짚기를 막 열었어\n\n방금 시기를 더 열었어 — 새로 들어온 시기 재료로 풀어줘(정리 톤 금지). 새 재료는 위 [시기] 줄들이야.`;

export function buildSajuTalkDynamic(i: SajuTalkPromptInput, isFirstTurn: boolean): string {
  return [
    `[사주톡: ${i.concernLabel ?? CONCERN_LABEL[i.concern]} · ${depthLabel(i.concern, i.depth)}]`,
    visitBlock(i),
    "",
    formatTalkMaterial(i.material, i.names),
  ].join("\n") +
    (isFirstTurn ? firstTurnBlock(i) : "") +
    (i.timingJustOpened ? JUST_OPENED_GUIDE : "") +
    (i.timingOfferCandidate ? timingOfferGuide(i.depth) : "");
}
