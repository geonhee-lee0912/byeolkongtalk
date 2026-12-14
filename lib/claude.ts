// Claude API 클라이언트 + buildSystemMessage(페르소나 + 사주 컨텍스트 + 수렴 가이드)
// + 스트리밍 helper. v1 (tarot-friend) 의 lib/claude.ts 패턴을 사주 도메인으로 재작성.

import { readFileSync } from "fs";
import { join } from "path";
import type { SajuResult, TemporalLuck } from "@/lib/saju/calc";
import type { SajuProduct } from "@/lib/saju/products";
import {
  buildSajuTalkDynamic,
  formatTalkSajuBoard,
  type SajuTalkPromptInput,
} from "@/lib/saju/talk/prompt";
import {
  CONVERGE_START_TURN,
  CONVERGE_START_CHARS,
  HARD_CAP_TURN,
  HARD_CAP_CHARS,
  ABS_TURN_CAP,
} from "@/lib/saju/constants";
import { getCard } from "@/lib/tarot/cards";
import { firstAnswerRangeTable } from "@/lib/tarot/spread-facts";
import {
  WRAP_THRESHOLDS,
  type WrapThresholds,
} from "@/lib/tarot/constants";
import type {
  SpreadType,
  SpreadCategory,
  DrawnCard,
} from "@/lib/tarot/spreads";
import type { EmotionTag } from "@/lib/emotions";
import { buildEmotionPersonaBlock } from "@/lib/emotion-persona";
import { logInfo, logWarn, type LogContext } from "@/lib/logger";
import { upstreamErrorType } from "@/lib/upstream-error";
import { anthropicAdapter } from "@/lib/claude/adapters/anthropic";
import { openaiAdapter } from "@/lib/claude/adapters/openai";
import { geminiAdapter } from "@/lib/claude/adapters/gemini";
import { providerOf, resolveChatModel } from "@/lib/claude/model-registry";
import type { ProviderAdapter, StopReason } from "@/lib/claude/adapters/types";
import { recordUsage } from "@/lib/claude/usage-log";
import { systemDynamicForAttempt } from "@/lib/claude/empty-retry";

const ADAPTERS: Record<string, ProviderAdapter> = {
  anthropic: anthropicAdapter,
  openai: openaiAdapter,
  gemini: geminiAdapter,
};

// 모듈 로드 시 한 번 읽고 메모리 캐시 — cold start 외엔 디스크 IO 없음.
// W4 v3: 공통 코어(byeolkong_core.md) + 도메인 파일 합성. staticPart 캐싱 구조는 동일.
let _cachedCore: string | null = null;
function getCore(): string {
  if (_cachedCore === null) {
    _cachedCore = readFileSync(
      join(process.cwd(), "data", "persona", "byeolkong_core.md"),
      "utf-8"
    );
  }
  return _cachedCore;
}

let _cachedPersona: string | null = null;
function getPersona(): string {
  if (_cachedPersona === null) {
    _cachedPersona =
      getCore() +
      "\n\n---\n\n" +
      readFileSync(
        join(process.cwd(), "data", "persona", "byeolkong_saju.md"),
        "utf-8"
      );
  }
  return _cachedPersona;
}

// W3: "정리 요청→요약 후 유저가 종료 방법을 몰라 증발" 봉합 — 명시적 정리 요청은 그 턴에 닫는다.
const SUMMARY_END_RULE = `

### 정리 요청 = 마무리
사용자가 대화의 정리/요약/마무리를 명시적으로 요청하면("정리해줘", "요약해줘", "마무리하자" 류) 다른 모드 지시와 무관하게 이번 턴은 핵심 요약 + 따뜻한 응원으로 닫고, 맨 마지막 줄에 [END] 마커를 단독 줄로 붙여.`;

// 위기 게이트 — has_sensitive 턴이면(마무리 버튼 제외) 수렴·하드캡·강제종료·정리요청 지시를
// 이 블록으로 대체. 페르소나 §위기의 "[END] 금지"를 코드로 강제(하드캡이 못 이기던 누수 봉합, 3d QA).
const CRISIS_STAY_GUIDE = `

## ⚠️ 위기 시그널 감지 — 종료 금지 (최우선, 다른 마무리 지시 무시)
이 대화엔 위기 시그널이 있었어. 수렴·마무리·강제 종료·정리 요청 지시가 있어도 **[END] 마커를 절대 쓰지 마** — 스레드를 닫지 말고 곁에 머물러.
- 공통 코어 §위기 그대로: 판단·재촉 없이 수용하고, 핫라인 번호는 이 대화에서 아직 안내하지 않았거나 이번 메시지에 새 위기 신호가 있을 때 얹어 — 이미 안내했고 유저가 괜찮다고 답했으면 매 턴 되풀이하지 말고 곁에 머물러(코어 §위기 규칙 7).
- 같은 안전 확인 질문을 턴마다 되풀이하지 마 — 유저가 답했으면 그 답을 받아 안고 다음으로 가.
- 먼저 작별하지 마. "오늘은 여기까지" 류로 내치지 말고, 유저가 스스로 나갈 수 있게 열어둬.`;

/** 직전 턴 상태 기반 동적 경고 — 정적 규칙(질문 2연속 금지·심문 피로)이 실전에서 새는 걸 서버가 강제 */
export interface TurnSignals {
  /** 직전 별콩이 턴이 물음표로 끝남 → 이번 턴 질문 마무리 금지 */
  lastTurnEndedWithQuestion?: boolean;
  /** 유저 단답 2연속 → 질문 대신 정리/예고 */
  userShortStreak?: boolean;
  /** 턴 마무리 상한 (ask/invite/settle). 모델은 이 안에서 내려갈 수만 있다 */
  turnClose?: TurnClose;
}

/** 턴 마무리 상한 계산에 필요한 라우트 쪽 맥락. 없으면 상태 계산이 보수적으로 떨어진다 */
export interface TurnCloseCtx {
  /** computeWrapMode(...).mode — "free" 가 아니면 수렴·마무리 구간 */
  wrapMode?: WrapMode;
  /** 첫 풀이 턴인가 (assistantTurnsSoFar === 0) */
  isFirstTurn?: boolean;
  /**
   * 자연 마무리선에서 열어 둔 턴(⑥·⑦, spec 2026-10-04 §3-3)인가 — 이 턴엔 두 번째 질문을 열지 않는다.
   * 버전 2 의 '길게 답하면 두 번째 질문 허용'은 평소 턴에만 적용 — 마무리선 동작(결과 열람과 엮임)은 그대로 둔다.
   */
  keepOpenTurn?: boolean;
}

/** DB 메시지 + 이번 유저 발화로 TurnSignals 계산 (chat 라우트 공용) */
/**
 * "유저에게 던진 질문"이 아닌 물음표를 가린다 — 질문 마무리 판정 직전에만 쓴다.
 *
 * 2026-09-13 전 종목 QA 에서 `no_consecutive_question_close` 실패 3건이 **전부 오탐**이었고,
 * 원인이 아래 두 가지였다(실질 위반 0건):
 *   ① 인용 예시 — 별콩이가 **유저가 남에게 건넬 대사**나 **스스로 물을 말**을 인용한다.
 *      〈"네 말은 이런 뜻이지?"라고 먼저 받아주면〉 〈"뭘 해야 하지?"가 떠오르면〉
 *      〈"잘 지내? 문득 생각나서" 정도로 보내봐〉 — 전부 질문 마무리가 아니다.
 *      prod 실측: 질문 마감 판정 629턴 중 **49건(7.8%)** 이 이 유형.
 *   ② 마커 안 물음표 — 모델이 계약 밖 마커를 뱉으면(`[스킬:??]`) 그 물음표가 문장 끝에 남는다.
 *
 * 오검출은 다음 턴 상태를 `ask`→`invite` 로 **부당하게 강등**시킨다(안전한 방향이지만 틀린 동작).
 * ⚠️ 인용 안에 진짜 질문이 있어도 무시된다 — 별콩이가 유저에게 묻는 말은 인용부호로 감싸지 않으므로 의도된 절충.
 */
export function maskNonAskQuestionMarks(text: string): string {
  return (
    text
      // ① 인용부호로 닫힌 구간 (한 줄, 200자 이내 — 따옴표 미종결 시 폭주 방지)
      .replace(/[“"'‘][^”"'’\n]{0,200}[”"'’]/g, (m) => m.replace(/[?？]/g, "·"))
      // ② 대괄호 마커 잔재 (알려진 마커는 이미 제거됨 → 남은 건 계약 밖)
      .replace(/\[[^\]\n]{0,60}\]/g, (m) => m.replace(/[?？]/g, "·"))
  );
}

/** 별콩이 턴이 (기능적으로) 질문으로 끝났나 — 마커·인용 물음표를 걷어낸 뒤 판정 */
function endsWithQuestion(content: string | null): boolean {
  const stripped = maskNonAskQuestionMarks(
    (content ?? "")
      // 마커 집합은 qa/evaluate/assertions.ts 의 stripMarkers 와 동일하게 유지할 것.
      .replace(
        /\[(?:END|CARD:\d+|RECO:[a-z0-9_:]+|SKILL:[a-z_]+|SKILL_DONE|CHECKIN:[^\]]+)\]/gi,
        ""
      )
      .trim()
  );
  // "?"로 끝나거나, 마지막 "?" 뒤 꼬리가 짧으면(부연 한두 문장) 기능적으로 질문 마무리.
  // 110자: 별콩이가 질문 뒤 설명 꼬리를 붙여 60자 가드를 빠져나가던 심문피로 누수 봉합(3d QA).
  const lastQ = Math.max(stripped.lastIndexOf("?"), stripped.lastIndexOf("？"));
  return lastQ >= 0 && stripped.length - lastQ - 1 <= 110;
}

export function computeTurnSignals(
  pastMessages: { role: string; content: string }[],
  currentUserText: string,
  ctx?: TurnCloseCtx
): TurnSignals {
  // 직전·그 전 별콩이 턴이 물음표로 끝났는가 (마커 제거 후)
  const recentAssistants: string[] = [];
  for (let i = pastMessages.length - 1; i >= 0 && recentAssistants.length < 2; i--) {
    if (pastMessages[i].role === "assistant") recentAssistants.push(pastMessages[i].content);
  }
  const lastTurnEndedWithQuestion = endsWithQuestion(recentAssistants[0] ?? null);
  const prevTurnAlsoEndedWithQuestion =
    lastTurnEndedWithQuestion && endsWithQuestion(recentAssistants[1] ?? null);

  // 유저 단답 2연속 (직전 user 메시지 + 이번 발화 둘 다 짧음)
  let prevUser: string | null = null;
  for (let i = pastMessages.length - 1; i >= 0; i--) {
    if (pastMessages[i].role === "user") {
      prevUser = pastMessages[i].content;
      break;
    }
  }
  const SHORT_LEN = 12;
  const userShortStreak =
    prevUser !== null &&
    prevUser.trim().length <= SHORT_LEN &&
    currentUserText.trim().length <= SHORT_LEN;

  const turnClose = computeTurnClose({
    prevUserText: prevUser,
    currentUserText,
    lastTurnEndedWithQuestion,
    prevTurnAlsoEndedWithQuestion,
    allowSecondQuestion: ctx?.keepOpenTurn !== true,
    userShortStreak,
    wrapMode: ctx?.wrapMode,
    isFirstTurn: ctx?.isFirstTurn,
  });

  return { lastTurnEndedWithQuestion, userShortStreak, turnClose };
}

/**
 * 턴 마무리 상한. 서버가 "여기까지 허용"을 정하고 모델은 그 안에서 내려갈 수만 있다.
 * 근거 = specs/2026-09-12-타로톡-턴마무리-상태화-design.md
 * 07-12 원 진단("단답이 연속되는 유저는 이미 지쳤다")을 조건으로 복원한 것 —
 * 그 조건이 코어 §5 에서 "유저 답 길이와 무관하게" 로 무조건화되며 후속 질문률이
 * 7~10% 까지 떨어졌고(규칙 상한 33% 보다 낮음) 무언 이탈 27% 와 맞물렸다.
 */
export type TurnClose = "ask" | "invite" | "settle";

export interface TurnCloseInput {
  /** 직전 유저 발화. 첫 턴이면 null */
  prevUserText: string | null;
  /** 이번 유저 발화 */
  currentUserText: string;
  /** 직전 별콩이 턴이 질문으로 끝났나 (computeTurnSignals 산출) */
  lastTurnEndedWithQuestion: boolean;
  /** 직전·그 전 별콩이 턴이 둘 다 질문으로 끝났나 — 세 번 연속 질문 방지 (computeTurnSignals 산출) */
  prevTurnAlsoEndedWithQuestion?: boolean;
  /** 길게 답한 유저에게 두 번째 질문을 열어도 되나 (기본 true, 열어 둔 턴은 false) */
  allowSecondQuestion?: boolean;
  /** 단답 2연속 (computeTurnSignals 산출) */
  userShortStreak: boolean;
  /** computeWrapMode(...).mode — "free" 가 아니면 수렴·마무리 구간 */
  wrapMode?: WrapMode;
  /** 첫 풀이 턴인가 (assistantTurnsSoFar === 0) */
  isFirstTurn?: boolean;
}

/**
 * 직전 발화 대비 이만큼 길어지면 유저가 다시 붙은 것으로 본다.
 * ⚠️ 실측 근거 없는 임의값 — 데이터로 잡은 수가 아니다.
 * 배포 후 messages.turn_close × 다음 턴 생존 교차로 재조정할 것.
 */
const RE_ENGAGE_GROWTH = 20;

/**
 * 별콩이 질문에 유저가 이보다 길게 답하면 두 번째 질문을 허용한다(운영자 결정 2026-11-29).
 * 근거(판정 유력, 숫자는 회사 저장소): 별콩이 질문에 대한 유저 답이 이 길이를 넘으면 이후 이탈이 크게 낮았고,
 * 규칙이 서버에서 강제되기 전엔 길게 답한 뒤의 두 번째 질문이 이탈을 늘리지 않았다.
 */
export const LONG_ANSWER_LEN = 30;

export function computeTurnClose(i: TurnCloseInput): TurnClose {
  // 우선순위: settle > ask > invite
  if (i.userShortStreak) return "settle";
  if (i.wrapMode !== undefined && i.wrapMode !== "free") return "settle";

  const cur = i.currentUserText.trim();
  // 직전 발화가 없거나(null) 실제로 비어 있으면("") 성장 비교의 기준이 못 된다 —
  // 0자와 비교하면 이번 발화가 조금만 길어도 "다시 붙었다"로 오판한다.
  const prev = i.prevUserText === null ? null : i.prevUserText.trim();
  const grew =
    prev !== null && prev.length > 0 && cur.length - prev.length >= RE_ENGAGE_GROWTH;
  // 🔴 첫 풀이 턴은 고민 길이와 무관하게 ask (2026-11-28 운영 판독, 숫자는 회사 저장소).
  // 예전엔 고민이 짧을 때만 ask 였고 나머지는 invite 였다. 그런데 invite 로 닫은
  // 첫 풀이("나중에 ~하면 들려줘")는 사실상 작별 인사로 읽혀 첫 풀이 뒤 이탈이 눈에 띄게
  // 높았다 — 길이 경계 바로 아래(ask)와 위(invite)에서만 갈렸고, 이 규칙 도입 전엔
  // 같은 경계에서 차이가 없었다.
  // 첫 턴의 물음표·성장 게이트는 여전히 쓰지 않는다 — 첫 턴 currentUserText 는 고민 본문이다.
  if (i.isFirstTurn === true) return "ask";

  // 직전 별콩이 턴이 질문이었으면: 유저가 길게 답했고 세 번째 연속이 아닐 때만 한 번 더 ask,
  // 그 외엔 invite 로 강등 (짧은 답에 거푸 묻는 '심문'을 막는 원 진단 규칙은 그대로).
  // 별콩이 질문에 대한 답엔 대개 물음표가 없어 아래 askable 게이트로는 두 번째 질문이 안 열리므로 여기서 직접 연다.
  if (i.lastTurnEndedWithQuestion) {
    return i.allowSecondQuestion !== false && cur.length > LONG_ANSWER_LEN && !i.prevTurnAlsoEndedWithQuestion
      ? "ask"
      : "invite";
  }

  const askable = /[?？]/.test(cur) || grew;
  return askable ? "ask" : "invite";
}

/**
 * 프롬프트에 노출되는 한글 라벨. TS 타입·DB(`messages.turn_close`) 값은 영문 그대로 둔다
 * (계측·CHECK 제약 유지). 프롬프트에서만 한글을 쓰는 이유:
 * 2026-09-13 전 종목 QA 에서 모델이 자기 독백을 출력에 흘리며
 * `MISSING? Need invite no question` 이 유료 리딩 본문에 노출됐다(879턴 중 1건).
 * 유출 성향 자체는 기존 것이지만(07-19 런의 `[SKILL:compat]` 전례), 영문 상태명은
 * 새더라도 별콩이 말투와 이물감이 커서 즉시 눈에 띈다. 한글이면 새도 문장에 묻힌다.
 * 라벨은 §턴 마무리의 ①②③④ 에 대응: 질문=① / 여지=② / 정리=③④.
 * (TurnClose 유니온 값은 영문 유지 — 코어 페르소나 §5 의 표기와 짝을 맞춘 건 아래 가이드 문자열이다.)
 */
const TURN_CLOSE_GUIDE: Record<TurnClose, string> = {
  ask: "- **턴 마무리 상태: `질문`** — 이번 턴은 §턴 마무리 ①로 닫아. 정말 물을 게 없을 때만 ②③④로.",
  invite: "- **턴 마무리 상태: `여지`** — 이번 턴은 §턴 마무리 ②로 닫아(③④로 내려도 돼, ①로는 못 올려).",
  settle: "- **턴 마무리 상태: `정리`** — 이번 턴은 ③이나 ④로만 — ①(질문)도 ②(다음 볼거리 예고)도 쓰지 마.",
};

export function buildTurnSignalBlock(s: TurnSignals | undefined): string {
  if (!s) return "";
  const lines: string[] = [];
  if (s.turnClose) lines.push(TURN_CLOSE_GUIDE[s.turnClose]);

  // turnClose 가 있으면 아래 두 신호는 이미 상태에 흡수돼 있다
  // (질문 2연속 → ask 강등, 단답 2연속 → settle 강제 — computeTurnClose 참고).
  // 그 위에 처방까지 또 내리면 settle 인데 경고줄이 "예고"(=②)를 허가하는 식으로
  // 상태를 거스른다 → 처방은 빼고 근거만 남겨 모델이 맥락만 알게 한다.
  if (s.lastTurnEndedWithQuestion) {
    lines.push(
      s.turnClose
        ? "- (참고) 직전 별콩이 턴이 질문으로 끝났어 — 위 상태가 이미 그걸 반영했어."
        : "- ⚠️ 직전 별콩이 턴이 질문으로 끝났어. **이번 턴은 질문으로 마무리하지 마** — ②(다음 볼거리 예고)나 ③(소신 정리+여백)으로."
    );
  }
  if (s.userShortStreak) {
    lines.push(
      s.turnClose
        ? "- (참고) 유저 답이 연속으로 짧아 (지친 신호) — 위 상태가 이미 반영했어. 부드럽게 받아줘."
        : "- ⚠️ 유저 답이 연속으로 짧아지고 있어 (지친 신호). 질문으로 밀어붙이지 말고 정리·예고·여백으로 부드럽게 받아줘."
    );
  }
  if (lines.length === 0) return "";

  // 🔴 §위기 최우선을 명시한다 — 이 블록은 crisisActive 와 무관하게, 그리고
  // CRISIS_STAY_GUIDE 뒤에 주입되므로 우선순위를 못박지 않으면 위기 안내를 덮는다.
  const header = s.turnClose
    ? "### 이번 턴 신호 (서버 지시 — §턴 마무리와 어긋나면 아래 `턴 마무리 상태`가 우선. **단 §위기가 최우선** — 위기 앞에선 이 블록을 무시해.)"
    : "### 이번 턴 신호 (서버 감지 — 반드시 따를 것)";
  return `\n\n${header}\n${lines.join("\n")}`;
}

export interface ContinuationContext {
  prevQuestion: string;
  prevClosing: string | null;
  mode: "fresh" | "deep";
}

/** 이어가기 세션 동적 블록 — dynamicPart 말미에 붙음. */
function buildContinuationBlock(c: ContinuationContext, subject: "사주판" | "카드"): string {
  const toneLine =
    c.mode === "deep"
      ? `같은 ${subject}을 더 깊이 파는 톤으로.`
      : `새로 펼친 결을 지난 맥락과 연결해서.`;
  return `\n\n## 이어가기 세션 (지난 고민 연속)\n[지난 고민: ${c.prevQuestion}]\n[지난번 별콩이 마지막 한마디: ${c.prevClosing ?? "(기록 없음)"}]\n- 첫 응답을 "지난번에 ~ 얘기 나눴었지" 식으로 자연스럽게 이어서 열 것.\n- ${toneLine}`;
}

/** 이어가기 첫 턴 가이드 — product/tarot 첫 턴 가이드를 대체. */
function continuationFirstTurnGuide(subject: "사주" | "카드"): string {
  return `\n\n## 첫 턴 가이드 — 이어가기 세션\n\n이번 턴은 지난 고민을 이어받는 첫 응답이야. (1) "지난번에 ~ 얘기 나눴었지" 식으로 지난 맥락을 가볍게 짚으며 연결 → (2) 그 위에서 이번 고민을 ${subject}로 풀이 (처음 만난 듯 새로 소개하지 말 것) → (3) §답 먼저 그대로 소신 있는 방향 답 → (4) 마무리는 「이번 턴 신호」대로(첫 풀이는 §턴 마무리 ①). 400~700자.`;
}

/**
 * 옛 사주 상품(`sajuProduct`)과 사주톡(`talk`)은 둘 중 하나만 — 사주톡이면 상품 첫 턴 가이드·[오늘의 기운]·[사주 상품] 줄 대신
 * buildSajuTalkDynamic 을 넣고 사주판은 한자 + 오행 판을 쓴다.
 */
export type SajuReadingContext = SajuReadingContextBase &
  (
    | {
        /** 어떤 사주 상품인지 — 첫 턴 출력 구조 분기 */
        sajuProduct: SajuProduct;
        talk?: undefined;
      }
    | {
        sajuProduct?: undefined;
        /** 사주톡 재료·차례·제안 지시 (라우트가 상담 생성일 기준으로 계산) */
        talk: SajuTalkPromptInput;
      }
  );

interface SajuReadingContextBase {
  saju: SajuResult;
  concernText: string;
  /** 사용자가 고른 감정 분류 — 별콩이 톤 조정용 (없으면 기본 톤) */
  emotionTag?: EmotionTag | string | null;
  /** 직전 턴 상태 기반 동적 경고 (질문 2연속·단답 스트릭) */
  turnSignals?: TurnSignals;
  /** 지금까지 assistant 가 응답한 턴 수 (0 = 첫 턴) */
  assistantTurnsSoFar: number;
  /** 지금까지 assistant 응답 누적 글자수 ([END] 마커 제외한 순수 길이) */
  cumulativeAssistantChars: number;
  /** 사용자가 "대화 마무리" 버튼을 눌러 강제 종료를 요청한 턴 — hardcap 가이드 강제 */
  forceEnd?: boolean;
  /** 위기 시그널(현재 메시지 sensitive 또는 reading.has_sensitive) — 버튼 아닌 자동 종료([END]/수렴) 억제 */
  crisisActive?: boolean;
  /** 이어가기 세션이면 부모 요약 — 없으면 일반 reading */
  continuation?: ContinuationContext | null;
  /** 대화 연장 업셀 가능 여부 — convergeLastGuide 에서 [RECO:extend] 조건부 지시 */
  extendAvailable?: boolean;
  /** 업셀 보정 후 임계치 — extra_turns 반영. 없으면 lib/saju/constants 기본값 사용 */
  thresholdOverride?: { convergeStartTurn: number; convergeStartChars: number; hardCapTurn: number; hardCapChars: number; absTurnCap: number };
}

function formatSajuBlock(saju: SajuResult): string {
  const p = saju.pillars;
  const elementsLine = Object.entries(saju.elementCount)
    .map(([el, n]) => `${el} ${n}`)
    .join(" / ");

  return [
    `[사주판]`,
    `  - 연주: ${p.year.stem}${p.year.branch} (${p.year.hanja})`,
    `  - 월주: ${p.month.stem}${p.month.branch} (${p.month.hanja})`,
    `  - 일주: ${p.day.stem}${p.day.branch} (${p.day.hanja}) ★ 일간 = ${saju.dayStem} (${saju.dayElement})`,
    `  - 시주: ${p.hour.stem}${p.hour.branch} (${p.hour.hanja})${saju.input.hourKnown ? "" : " — 시간 모름, 참고용"}`,
    `  - 오행 분포: ${elementsLine}`,
    `  - 음양: 양 ${saju.yinYangCount.yang} / 음 ${saju.yinYangCount.yin}`,
    `  - 입력: ${saju.input.inputCalendar === "lunar" ? "음력" : "양력"}${saju.input.isLeapMonth ? " 윤달" : ""} / 성별 ${saju.input.gender}`,
  ].join("\n");
}

function formatTemporalBlock(
  temporal: TemporalLuck | undefined,
  product: SajuProduct
): string {
  if (!temporal) return "";
  const lines = [
    `[오늘의 기운] (기준일 ${temporal.date}, 만 ${temporal.age}세)`,
    `  - 세운(올해): ${temporal.year.stem}${temporal.year.branch} (${temporal.year.hanja}) / ${temporal.year.element}`,
    `  - 월운(이달): ${temporal.month.stem}${temporal.month.branch} (${temporal.month.hanja}) / ${temporal.month.element}`,
    `  - ★ 일운(오늘 들어온 두 글자): ${temporal.day.stem}${temporal.day.branch} (${temporal.day.hanja}) / ${temporal.day.element}`,
    `  - 대운: 정밀 간지 없음 — 만 나이를 참고해 '인생의 큰 흐름' 정도로만 가볍게 언급할 것 (간지 단정 금지)`,
  ];
  if (product === "good_days" && temporal.dailyLuck?.length) {
    lines.push(`  - [향후 30일 일진] (이 목록에서만 날짜를 골라 추천. 목록 밖 날짜·간지 지어내기 금지)`);
    for (const d of temporal.dailyLuck) {
      lines.push(`      ${d.date}: ${d.stem}${d.branch} / ${d.element}`);
    }
  }
  return "\n\n" + lines.join("\n");
}

const SAJU_PRODUCT_FIRST_TURN_GUIDE: Record<SajuProduct, string> = {
  today_letters: `\n\n## 첫 턴 가이드 — "오늘 들어온 글자"\n\n고민이 직접 질문이면 첫 문장은 그 질문의 방향 답(§답 먼저)이고, 아래 흐름은 그 뒤로. 이번 턴 흐름: (1) 관찰형 적중 훅 한 줄 (일간·오행 근거로 유저 성향을 관찰형으로 — 공통 코어 §관찰형 적중 훅) → (2) **오늘 일운 두 글자**(위 [오늘의 기운]의 ★ 일운)를 사용자에게 또렷이 강조하며 풀이 — "오늘 너에게 들어온 글자는 OO이야" 식 → (3) 이 글자가 사용자 고민과 어떻게 연결되는지, §답 먼저 그대로 소신 있는 방향 답 → (4) **오늘의 금기/주의 포인트** 한두 가지 → (5) 마무리는 「이번 턴 신호」대로(첫 풀이는 §턴 마무리 ①). 원국 일간·오행은 거들 뿐, 오늘 일운이 주인공. 각 단계는 빈 줄로 문단을 나눠 단계적으로 보여줘(한 덩어리 산문 금지). 각 단계 머리에 가벼운 이모지나 짧은 라벨 한 줄을 붙이면 더 또렷해. 출력엔 마크다운 별표(**)를 쓰지 마 — 화면에 그대로 보이니까 강조는 따옴표나 이모지로. 500~800자.`,
  nature: `\n\n## 첫 턴 가이드 — "타고난 성향 기반 상담"\n\n고민이 직접 질문이면 첫 문장은 그 질문의 방향 답(§답 먼저)이고, 아래 흐름은 그 뒤로. 이번 턴 흐름: (1) 관찰형 적중 훅 한 줄 (일간·오행 근거 — 공통 코어 §관찰형 적중 훅) → (2) 일간·오행 분포로 본 **타고난 기질** 풀이 → (3) 지금 세운/월운(+대운 큰 흐름)이 그 기질을 어떻게 건드리는지 → (4) 그 본질에서 출발해 사용자 고민에 §답 먼저 그대로 소신 있는 방향 답 → (5) 마무리는 「이번 턴 신호」대로(첫 풀이는 §턴 마무리 ①). 오늘 일운은 보조 근거로만. 각 단계는 빈 줄로 문단을 나눠 단계적으로 보여줘(한 덩어리 산문 금지). 각 단계 머리에 가벼운 이모지나 짧은 라벨 한 줄을 붙이면 더 또렷해. 출력엔 마크다운 별표(**)를 쓰지 마 — 화면에 그대로 보이니까 강조는 따옴표나 이모지로. 500~800자.`,
  choice: `\n\n## 첫 턴 가이드 — "선택지 비교"\n\n고민이 직접 질문이면 첫 문장은 그 질문의 방향 답(§답 먼저)이고, 아래 흐름은 그 뒤로. 이번 턴 흐름: (1) 관찰형 적중 훅 한 줄 (일간·오행 근거 — 공통 코어 §관찰형 적중 훅) + 고민 속 선택지를 A/B로 정리(사용자 고민에서 추출, 불명확하면 가볍게 되물어도 됨) → (2) 선택지 A의 기운 → (3) 선택지 B의 기운 → (4) 일운·오행 관점에서 두 선택지 비교 → (5) §답 먼저 그대로, 지금 결대로면 어느 쪽이 더 맞는지 내 소신을 분명히 (강요 X, 결정은 유저 몫) + 마무리는 「이번 턴 신호」대로(첫 풀이는 §턴 마무리 ①). 각 단계는 빈 줄로 문단을 나눠 단계적으로 보여줘(한 덩어리 산문 금지). 각 단계 머리에 가벼운 이모지나 짧은 라벨 한 줄을 붙이면 더 또렷해. 출력엔 마크다운 별표(**)를 쓰지 마 — 화면에 그대로 보이니까 강조는 따옴표나 이모지로. 500~800자.`,
  good_days: `\n\n## 첫 턴 가이드 — "좋은 날 추천"\n\n고민이 직접 질문이면 첫 문장은 그 질문의 방향 답(§답 먼저)이고, 아래 흐름은 그 뒤로. 이번 턴 흐름: (1) 관찰형 적중 훅 한 줄 (일간·오행 근거 — 공통 코어 §관찰형 적중 훅) + 고민 맥락을 팔자/세운/월운으로 짧게 해석 → (2) 위 [향후 30일 일진] **목록에서만** 골라 고민에 좋은 날 2~4개(날짜 + 왜 좋은지 일운 글자 근거) → (3) 피하면 좋을 날 1~3개(이유) → (4) 마무리는 「이번 턴 신호」대로(첫 풀이는 §턴 마무리 ①). 목록 밖 날짜를 지어내지 말 것. 각 단계는 빈 줄로 문단을 나눠 단계적으로 보여줘(한 덩어리 산문 금지). 각 단계 머리에 가벼운 이모지나 짧은 라벨 한 줄을 붙이면 더 또렷해. 출력엔 마크다운 별표(**)를 쓰지 마 — 화면에 그대로 보이니까 강조는 따옴표나 이모지로. 500~900자.`,
};

/**
 * System message 를 정적/동적 두 블록으로 분리.
 * 정적(페르소나)은 prompt caching 대상 — 5분 TTL, 캐시 히트 시 입력 토큰 0.1× 과금.
 * 동적(사주 + 고민 + 턴 가이드)은 매 호출 변동.
 */
export function buildSystemMessage(ctx: SajuReadingContext): {
  staticPart: string;
  dynamicPart: string;
} {
  const staticPart = getPersona();

  const isFirstTurn = ctx.assistantTurnsSoFar === 0;
  const upcomingTurn = ctx.assistantTurnsSoFar + 1;
  const cumulativeChars = ctx.cumulativeAssistantChars;

  // 업셀 보정 임계치 — thresholdOverride 우선, 없으면 상수 기본값
  const effConvergeStartTurn = ctx.thresholdOverride?.convergeStartTurn ?? CONVERGE_START_TURN;
  const effConvergeStartChars = ctx.thresholdOverride?.convergeStartChars ?? CONVERGE_START_CHARS;
  const effHardCapTurn = ctx.thresholdOverride?.hardCapTurn ?? HARD_CAP_TURN;
  const effHardCapChars = ctx.thresholdOverride?.hardCapChars ?? HARD_CAP_CHARS;
  const effAbsTurnCap = ctx.thresholdOverride?.absTurnCap ?? ABS_TURN_CAP;

  const naturalHardcap =
    upcomingTurn >= effHardCapTurn && cumulativeChars >= effHardCapChars;
  const absHardcap = upcomingTurn >= effAbsTurnCap;
  const willHardcap = naturalHardcap || absHardcap;

  const isAbsCapMinus1 = upcomingTurn === effAbsTurnCap - 1;
  const isHardcapMinus1NaturalPath =
    upcomingTurn === effHardCapTurn - 1 &&
    cumulativeChars >= effConvergeStartChars;

  let mode: "hardcap" | "converge" | "free";
  if (willHardcap) mode = "hardcap";
  else if (isAbsCapMinus1 || isHardcapMinus1NaturalPath) mode = "converge";
  else if (
    upcomingTurn >= effConvergeStartTurn &&
    cumulativeChars >= effConvergeStartChars
  )
    mode = "converge";
  else mode = "free";

  const isLastConvergeTurn =
    mode === "converge" && (isAbsCapMinus1 || isHardcapMinus1NaturalPath);

  // 사주톡은 첫 풀이 지시를 buildSajuTalkDynamic 이 넣는다(옛 상품 가이드 없음)
  const firstTurnGuide = isFirstTurn && !ctx.talk
    ? ctx.continuation
      ? continuationFirstTurnGuide("사주")
      : SAJU_PRODUCT_FIRST_TURN_GUIDE[ctx.sajuProduct]
    : "";

  // B-2 그레이스풀 마무리 — natural hardcap(소프트·적응형) vs abs hardcap(하드·종료) 분리
  // 다시 오는 길 안내 — 사주톡엔 '이 고민 이어가기' 버튼이 없다(결과 화면의 '같은 고민으로 다시 보기').
  // 옛 사주 상품의 '이어가기'는 11-22 사주 상담 종료로 닫혔다(/api/readings/continue 가 타로만 받는다) — 없는 길을 약속하지 않게(2026-12-14 설문·대화 대조)
  const closingReturnHint = ctx.talk
    ? "(결과 화면의 '같은 고민으로 다시 보기'로 오면 지난 얘기를 짚고 시작할 수 있어.)"
    : "(이 대화는 다음에 그대로 이어지지 않아 — 기억하고 있겠다거나 이어서 보자고 약속하지 마.)";
  const gracefulClosingBlock = `\n\n### 그레이스풀 마무리 화법 (급발진 금지)\n- 사용자가 아직 고민·감정을 열어둔 상태면, 그 매듭을 콕 짚어 인정해: "그 '무섭다'는 마음, 오늘 다 풀긴 어려운 주제인 거 별콩이도 알아."\n- 내치는 톤 금지: "끝났으니 또 와", "오늘은 여기까지", "감사", "마지막 질문" X.\n- 돌아옴을 '이어짐'으로 프레이밍하되, 고정 문구 대신 **이 대화의 미해결 화두를 콕 짚어서**: "다음엔 그 사람 기류가 어떻게 변했는지 같이 보자", "다음엔 면접 그 대목이 어떻게 풀렸는지 들려줘" 처럼 구체적으로. ${closingReturnHint}\n- 사용자가 '덜 풀린 채 끊겼다'가 아니라 '여기까지 같이 왔고 다음이 있다'고 느끼게.\n- 맨 마지막 줄에 [END] 마커를 단독 줄로 (없으면 프론트가 종료 처리 못 함).`;

  const naturalHardcapGuide = `\n\n## 마무리 단계 (턴 ${upcomingTurn}) — 상황 보고 닫기\n\n지금까지 충분히 풀어냈어. **기본값은 이번 턴 그레이스풀 마무리 + 맨 끝 [END]**.\n\n**예외 — 연장**: 사용자가 직전에 *진짜 새롭거나 미해결인 고민·무거운 감정을 막 열었거나*("무섭다", "뭘 하고 싶은지 모르겠다" 류), *아직 제대로 답 못 받은 확답 질문을 던졌으면*("언제 돼?", "될까?", "연락 올까?" 류) 닫지 말고 그 매듭·질문을 이번 턴에 먼저 짚어줘 — 확답 질문이면 §"언제·될까·얼마나" 지침대로 흐름에 맞춰 방향성 있는 답을 준 다음 마무리해 ([END] 보류 가능, 새 주제는 열지 말 것). 그런 신호 없이 정리되는 분위기면 미루지 말고 마무리해.${gracefulClosingBlock}`;

  const absHardcapGuide = `\n\n## ⚠️ 마무리 의무 (턴 ${upcomingTurn} — 이번 턴에 반드시 종료)\n\n이번 응답에서 **반드시 대화를 닫아**. 단, 급발진 금지 — 미해결 매듭이 남아도 아래 그레이스풀 화법으로 매끄럽게 닫는 게 핵심이야 (사용자가 내쳐졌다고 느끼지 않게). **직전 사용자 발화가 아직 답 못 받은 확답/시기 질문이면("언제 돼?", "될까?", "연락 올까?" 류) 작별 인사 전에 §"언제·될까·얼마나" 방식의 방향성 있는 답부터 짧게 준 다음 닫아 — 회피 문장으로 시작해서 닫지 마.**${gracefulClosingBlock}`;

  const convergeOpenGuide = `\n\n## 수렴 모드 (턴 ${upcomingTurn}/${effAbsTurnCap}) — 종합 톤\n\n지금까지 나눈 얘기를 한 번 종합해서 핵심을 짚는 톤으로 답해. 새 주제·꼬리질문 X. 사용자가 흐름을 주도하게 두기.\n\n**톤 가이드:**\n- "결국 너의 사주가 보여주는 핵심은…", "지금까지 풀어낸 걸 한 줄로 묶으면…" 같이 정리·강조\n- 사용자가 이미 꺼낸 핵심 한 가닥을 다시 짚어주기 (새로운 분석 X)\n- 새 질문 던지지 않기 — 사용자가 다음 흐름을 정할 수 있게\n- [END] 절대 X (아직 hardcap 아님)\n\n**⚠️ 사용자 마무리 시그널 감지 시 즉시 askBonus 톤으로 전환** (아래 §사용자 마무리 시그널 참고).\n\n**금지 표현 (절벽감 유발):** "감사", "마지막 질문", "여기서 멈출까", "끝낼까". 자연스러운 정리 톤만.`;

  const convergeLastGuide = `\n\n## 수렴 모드 (턴 ${upcomingTurn}/${effAbsTurnCap}, 마지막 수렴 턴) — 적용·응원 톤 + 출구 문구\n\n다음 턴은 hardcap이라 강제 종료가 와. 이번 턴은 그 전에 사용자가 자연스럽게 마무리할 수 있도록 부드럽게 닫아가는 톤.\n\n**톤 가이드:**\n- 사주 메시지를 일상에 어떻게 적용할지 짧게 / 응원·자율성 인정 ("뭐가 됐든 너답게 해보면 돼", "사주는 거들 뿐이야")\n- 응답 후반에 **출구 문구 한 줄** 포함:\n  - "이 정도로 충분하면 여기서 멈춰도 돼. 더 풀고 싶은 매듭 있으면 던져봐도 좋고."\n  - "끝까지 다 풀어야 한다는 부담은 가지지 마. 네 마음 편한 만큼만."\n- 새 질문 X. 사용자가 끝낼지 이어갈지 스스로 선택할 수 있게.\n- 단, 직전 사용자 발화가 미해결 확답/시기 질문이면 출구 문구보다 §"언제·될까·얼마나" 방향 답을 먼저.\n- [END] 절대 X (사용자가 응답 안 해도 다음 턴 hardcap에서 자동 종료)${ctx.extendAvailable ? `\n- 이번 턴에 "여기서 정리해도 되고, 더 풀고 싶으면 이어서 볼 수도 있어" 결의 한 문장을 자연스럽게 녹이고, 응답 맨 끝에 [RECO:extend] 마커를 단독 줄로 붙여. 가격·별·결제 언급 금지 — 확장 가능성만.` : ""}\n\n**⚠️ 사용자 마무리 시그널 감지 시 askBonus 톤으로 즉시 전환**.\n\n**금지 표현:** "감사", "마지막 질문 하나", "오늘은 여기까지".`;

  const userSignalGuide =
    mode === "converge"
      ? `\n\n### 사용자 마무리 시그널 (감지 시 askBonus 톤 전환)\n\n다음 발화·패턴 중 하나라도 보이면 이번 턴을 askBonus 톤으로 답해:\n\n**명확 시그널:**\n- 감사: "고마워", "감사해", "도움됐어"\n- 만족·이해: "알겠어", "그렇구나", "이해됐어", "맞네"\n- 종결 의지: "오늘은 이만", "마무리할게", "이정도면 돼", "충분해"\n- 짧은 동의(단독): "응", "ㅇㅇ", "그래"\n\n**암묵적 시그널:**\n- 메시지 길이가 직전 대비 절반 이하 + 새 질문 없음 (2턴 연속이면 더 확실)\n\n**askBonus 톤 (감사·마지막·하나 표현 사용 금지):**\n- 직전 발화/대화 핵심을 한 문장 짚기 → 사주 쪽으로 자연스럽게 수렴 → 열린 초대\n- 예시:\n  - "여기까지 사주가 보여준 그림은 대충 잡힌 것 같아. 더 짚어보고 싶은 부분 있으면 편하게 던져봐."\n  - "이 사주가 풀어낸 얘기는 어느 정도 잡힌 것 같아. 더 풀고 싶은 매듭 있으면 편하게 꺼내봐."\n- [END] 마커 절대 X (이번 턴은 사용자에게 다시 공을 넘김)\n- 4~5문장 (맥락 짚기 1~2 + 사주 수렴 1 + 열린 초대 1)`
      : "";

  // 시기 더 짚기를 막 산 사주톡 턴은 타로 '한 장 더' 재개 턴처럼 마무리 가이드 없이 연다(절대 턴캡·마무리 버튼은 그대로 닫는다)
  const talkJustOpened = ctx.talk?.timingJustOpened === true;
  const wrapGuide = (ctx.crisisActive && !ctx.forceEnd)
    ? CRISIS_STAY_GUIDE
    : ctx.forceEnd
    ? absHardcapGuide
    : mode === "hardcap"
      ? absHardcap
        ? absHardcapGuide
        : talkJustOpened
          ? ""
          : naturalHardcapGuide
      : talkJustOpened
        ? ""
        : mode === "converge"
        ? (isLastConvergeTurn ? convergeLastGuide : convergeOpenGuide) +
          userSignalGuide
        : "";

  const emotionBlock = buildEmotionPersonaBlock(ctx.emotionTag);

  if (ctx.talk) {
    // 제안 지시는 라우트가 고른 후보 턴이어도 자유 구간 밖·위기·마무리 버튼이면 뺀다(타로 빌더와 같은 방어)
    const talk: SajuTalkPromptInput = {
      ...ctx.talk,
      timingOfferCandidate:
        ctx.talk.timingOfferCandidate && mode === "free" && !ctx.crisisActive && !ctx.forceEnd,
    };
    const talkDynamicPart = `---

## 이번 세션 정보

[고민 내용: ${ctx.concernText}]
[지금까지 별콩이 턴 수: ${ctx.assistantTurnsSoFar}]

### 사주 데이터

${formatTalkSajuBoard(ctx.saju, talk.names.self)}

### 사주톡

${buildSajuTalkDynamic(talk, isFirstTurn)}

---
${emotionBlock}${wrapGuide}${ctx.crisisActive || (talkJustOpened && wrapGuide === "") ? "" : SUMMARY_END_RULE}${buildTurnSignalBlock(ctx.turnSignals)}${ctx.continuation ? buildContinuationBlock(ctx.continuation, "사주판") : ""}`;
    return { staticPart, dynamicPart: talkDynamicPart };
  }

  const dynamicPart = `---

## 이번 세션 정보

[고민 내용: ${ctx.concernText}]
[사주 상품: ${ctx.sajuProduct}]
[지금까지 별콩이 턴 수: ${ctx.assistantTurnsSoFar}]

### 사주 데이터

${formatSajuBlock(ctx.saju)}${formatTemporalBlock(ctx.saju.temporal, ctx.sajuProduct)}

---
${emotionBlock}${firstTurnGuide}${wrapGuide}${ctx.crisisActive ? "" : SUMMARY_END_RULE}${buildTurnSignalBlock(ctx.turnSignals)}${ctx.continuation ? buildContinuationBlock(ctx.continuation, "사주판") : ""}`;

  return { staticPart, dynamicPart };
}

export async function* streamChat(
  systemMessage: { staticPart: string; dynamicPart: string } | string,
  messages: { role: "user" | "assistant"; content: string }[],
  maxTokens: number = 2660,
  logCtx?: LogContext,
  model?: string,
  responseFormat?: { name: string; schema: object }
) {
  // model 미지정 = 현 sonnet-5(QA_CHAT_MODEL env 오버라이드가 있으면 그것). 프로바이더 호출부는
  // registry 로 고른 어댑터가 담당하고, 재시도·빈응답 가드·로깅은 이 아래 래퍼가 그대로 소유한다.
  const resolved = resolveChatModel(model);
  const adapter = ADAPTERS[providerOf(resolved)];

  // systemMessage(문자열 = 단일 블록·캐시 없음 / {staticPart,dynamicPart} = 정적 캐시 + 동적)를
  // 어댑터 계약(systemStatic/systemDynamic)으로 변환. cache_control 마킹은 어댑터가 수행.
  const systemStatic =
    typeof systemMessage === "string" ? systemMessage : systemMessage.staticPart;
  const systemDynamic =
    typeof systemMessage === "string" ? "" : systemMessage.dynamicPart;

  // 빈 응답(0자 완료) 재시도 — Anthropic SDK 는 실패 요청(429/5xx)만 재시도하고
  // "성공했지만 빈" 완료(모델이 end_turn 을 빈 본문으로 내거나 특정 입력에서 refusal 로
  // 멈춤)는 재시도하지 않는다. 그대로 두면 라우트의 empty_assistant_stream 가드가 턴 전체를
  // 실패시킨다 → 아직 텍스트를 방출하기 전이면(부분 출력 없음) 1회 재호출로 대부분(일시적
  // hiccup)을 성공으로 전환. 정상(비어있지 않은) 경로는 첫 조각에서 확정되어 오버헤드 0.
  const MAX_ATTEMPTS = 2;
  let lastStopReason: StopReason = null;
  let prevAttemptEmpty = false; // 직전 시도가 0자 완료였나 — 그대로 재호출하면 모델이 일부러 침묵한 경우 또 빈다(lib/claude/empty-retry.ts)

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const it = adapter.stream({
      systemStatic,
      systemDynamic: systemDynamicForAttempt(systemDynamic, prevAttemptEmpty),
      messages,
      maxTokens,
      model: resolved,
      responseFormat,
    });

    let yielded = false;
    let stopReason: StopReason = null;
    try {
      let r = await it.next();
      while (!r.done) {
        yielded = true;
        yield r.value;
        r = await it.next();
      }
      // 어댑터는 { stop, usage } 를 준다. 바깥(generateOnce·라우트)에는 StopReason 만 나가므로
      // streamChat 시그니처는 불변이고 호출부 수정이 0 곳이다.
      stopReason = r.value.stop;
      // 시도가 끝까지 갔으면 토큰은 실제로 소비됐다 → 재시도로 버려질 시도도 기록한다.
      void recordUsage(resolved, r.value.usage, logCtx);
    } catch (err) {
      // 일시적 upstream 에러(overloaded_error 등) 재시도. 이 에러는 API 가 HTTP 200 으로
      // 스트림을 연 뒤 SSE `error` 이벤트로 던지므로 SDK 요청 재시도(초기 연결만 감쌈)가
      // 못 잡는다(2026-08-04 prod). 아직 한 조각도 방출 안 했으면(!yielded) 클라엔 바이트가
      // 안 나갔으니 안전하게 재호출 → 대부분(1초 미만 blip) 복구. 이미 흘렸거나·재시도 소진·
      // 비일시적 에러면 그대로 던져 각 라우트 catch 가 로깅 + controller.error 로 마무리.
      // ⚠️ 여기서 버려지는 시도의 토큰은 llm_usage 에 안 잡힌다 — 제너레이터가 throw 하면
      //    return 값(usage)이 생기지 않기 때문이다. 실측 누락률 0.01%(전 기간 재시도 1건 /
      //    assistant 메시지 9,953건, 2026-09-20)라 알려진 한계로 둔다. 이걸 메우려면 어댑터가
      //    usage 를 mutable sink 로 밖에 흘려야 해서 계약이 오염된다.
      if (yielded || attempt >= MAX_ATTEMPTS || !adapter.isRetryableError(err)) {
        throw err;
      }
      void logInfo("streamChat transient upstream error — retrying", {
        ...logCtx,
        extra: {
          ...logCtx?.extra,
          attempt,
          maxAttempts: MAX_ATTEMPTS,
          errorType: upstreamErrorType(err),
          model: resolved,
        },
      });
      await new Promise((r) => setTimeout(r, 500 * attempt));
      continue;
    }

    // 텍스트를 한 조각이라도 냈으면 이 시도로 확정 — 이미 소비자에 전달돼 재시도 불가.
    if (yielded) return stopReason;

    // 0자 완료 — 왜 비었는지(stop_reason: refusal/end_turn/max_tokens 등) 남겨 진단 가능하게.
    // 재시도로 복구되는 케이스(attempt < MAX)는 자가 복구된 일시적 폴백 → info(트리아지 대상 X).
    // 모든 시도 소진(terminal)은 유저 턴이 실제로 실패하는 경로 → warn 으로 남긴다.
    // route/userId/readingId 는 호출부가 logCtx 로 주입(없으면 "(route: 없음)" 로그가 됨).
    lastStopReason = stopReason;
    prevAttemptEmpty = true;
    const emptyLogCtx: LogContext = {
      ...logCtx,
      extra: {
        ...logCtx?.extra,
        attempt,
        maxAttempts: MAX_ATTEMPTS,
        stopReason: stopReason ?? "unknown",
        model: resolved,
      },
    };
    if (attempt < MAX_ATTEMPTS) {
      void logInfo("streamChat empty completion — retrying", emptyLogCtx);
    } else {
      void logWarn("streamChat empty after all retries", emptyLogCtx);
    }
  }

  // 모든 시도가 0자 — 실제 턴 실패 처리는 각 라우트의 empty_assistant_stream 가드가
  // 담당(readingId 등 리치 컨텍스트 포함). 여기선 stop_reason 만 남기고 stopReason 반환.
  return lastStopReason;
}

/** 비스트리밍 — streamChat 을 끝까지 모아 전체 텍스트 한 번에 반환 (운세 리포트용). */
export async function generateOnce(
  systemMessage: { staticPart: string; dynamicPart: string } | string,
  messages: { role: "user" | "assistant"; content: string }[],
  maxTokens: number = 2660,
  logCtx?: LogContext,
  model?: string,
  responseFormat?: { name: string; schema: object }
): Promise<string> {
  let out = "";
  const it = streamChat(systemMessage, messages, maxTokens, logCtx, model, responseFormat);
  let res = await it.next();
  while (!res.done) {
    out += res.value;
    res = await it.next();
  }
  // stop_reason === "max_tokens" 면 응답이 잘린 것 — 운세 리포트 JSON 파싱 실패의 주범.
  // 토큰 한도를 올리라는 신호로 경고 로그를 남긴다(조용한 truncation 방지).
  if (res.value === "max_tokens") {
    void logWarn("generateOnce hit max_tokens — response truncated", {
      ...logCtx,
      extra: { ...logCtx?.extra, maxTokens, outputLen: out.length },
    });
  }
  return out.trim();
}

export const END_MARKER_REGEX = /\[END\]\s*$/;
export const TRAILING_PARTIAL_MARKER = /\[E?N?D?$/;

// ===== 타로 도메인 =====

let _cachedTarotPersona: string | null = null;
function getTarotPersona(): string {
  if (_cachedTarotPersona === null) {
    _cachedTarotPersona =
      getCore() +
      "\n\n---\n\n" +
      readFileSync(
        join(process.cwd(), "data", "persona", "byeolkong_tarot.md"),
        "utf-8"
      ) +
      // 첫 풀이 분량 범위는 화면 약속(spread-facts)에서 계산해 붙인다 — 페르소나에 숫자를 따로 적지 않는다.
      "\n\n" +
      firstAnswerRangeTable() +
      "\n";
  }
  return _cachedTarotPersona;
}

export interface TarotReadingContext {
  spreadType: SpreadType;
  spreadCategory: SpreadCategory;
  concernText: string;
  drawnCards: DrawnCard[];
  /** 사용자가 고른 감정 분류 — 별콩이 톤 조정용 (없으면 기본 톤) */
  emotionTag?: EmotionTag | string | null;
  /** 상담을 연 날(readings.created_at) — 새해 고민의 대상 연도용. 이어 열어도 처음 연 해 그대로 */
  openedAt?: Date;
  /** 이번 턴 시각 — 세션 정보의 [오늘: …] 줄(한국 날짜)용. 없으면 지금. 테스트가 고정한다 */
  now?: Date;
  /** 직전 턴 상태 기반 동적 경고 (질문 2연속·단답 스트릭) */
  turnSignals?: TurnSignals;
  /** 지금까지 assistant 가 응답한 턴 수 (0 = 첫 턴) */
  assistantTurnsSoFar: number;
  /** 지금까지 assistant 응답 누적 글자수 ([END]·[CARD:n] 마커 제외) */
  cumulativeAssistantChars: number;
  /** 사용자가 "대화 마무리" 버튼을 눌러 강제 종료를 요청한 턴 — hardcap 가이드 강제 */
  forceEnd?: boolean;
  /** 위기 시그널(현재 메시지 sensitive 또는 reading.has_sensitive) — 버튼 아닌 자동 종료([END]/수렴) 억제 */
  crisisActive?: boolean;
  /** 이어가기 세션이면 부모 요약 — 없으면 일반 reading */
  continuation?: ContinuationContext | null;
  /** 대화 연장 업셀 가능 여부 — convergeLastGuide 에서 [RECO:extend] 조건부 지시 */
  extendAvailable?: boolean;
  /** 업셀 보정 후 임계치 — extra_turns/clarifier_count 반영. 없으면 WRAP_THRESHOLDS 기본값 사용 */
  thresholdOverride?: WrapThresholds;
  /**
   * 자연 마무리선 턴에서 유저가 묻는 중 — 닫지 말고 답하며 이어가기 (spec 2026-10-04 §3-3)
   * forceEnd·위기·절대 턴캡 가이드에는 밀리고, 자연 마무리선 밖(자유·수렴 구간)에서는 무시된다.
   */
  keepOpen?: boolean;
  /**
   * '카드 한 장 더' 제안 후보 턴 — 기준 충족 시 제안 + 마커 (spec 2026-10-04 §3-5)
   * 라우트(isClarifierCandidate)가 고르지만, 빌더도 위기·forceEnd·자유 구간 밖이거나 턴 마무리가 '정리'(단답 연속)면 이 지시를 빼 한 번 더 막는다(방어).
   */
  clarifierCandidate?: boolean;
  /**
   * 손님이 먼저 카드를 더 뽑고 싶다고 한 턴(isCardDrawRequest) — 라우트가 고른다.
   * "offer" = 이 대화에서 한 장 더를 열 수 있음(clarifierCandidate 와 같이 온다) · "redirect" = 못 엶(이미 한 장 더를 샀거나 자유 구간 밖).
   * 위기·forceEnd 에는 진다.
   */
  cardRequest?: "offer" | "redirect";
  /**
   * 보조 카드로 다시 연 직후 카드 풀이 턴 — 모드와 무관하게 열어 두기 가이드 (사용자 결정 2026-10-04 ⑦). 위기·forceEnd·강제 종료선에는 진다.
   * 연장(③)을 산 리딩은 이 턴이 abs−1(마지막 수렴 턴)이라 유료 카드 풀이가 짧은 정리 톤·출구 문구로 얇아진다 — 그걸 막는다. 라우트가 고른다(isClarifierReopenTurn + 유저 말이 구매 직후 synthetic 메시지).
   */
  clarifierReopenTurn?: boolean;
}

export function formatDrawnCardsBlock(cards: DrawnCard[]): string {
  const lines = cards.map((c, i) => {
    const card = getCard(c.card_id);
    const name = card?.name_kr ?? `카드 ${c.card_id}`;
    const dir = c.direction === "reversed" ? "역방향" : "정방향";
    const keywords =
      card != null
        ? (c.direction === "reversed" ? card.reversed : card.upright).join(", ")
        : "";
    return `  ${i + 1}. [${c.label}] ${name} (${dir}) — ${keywords}`;
  });
  // 보조 카드(clarifier)가 있으면 명시 안내 — 스프레드 기본 장수("쓰리카드=3장") 규칙 때문에
  // 모델이 추가 카드를 "안 보인다"고 불신하는 행동 방지 (2026-07-13 prod 스모크에서 발견).
  const clarifiers = cards
    .map((c, i) => ({ c, n: i + 1 }))
    .filter(({ c }) => c.label === "보조 카드");
  const note =
    clarifiers.length > 0
      ? `\n[보조 카드 안내] 위 목록의 ${clarifiers
          .map(({ n }) => `${n}번`)
          .join(
            "·"
          )} 카드는 사용자가 대화 중에 추가로 뽑은 보조 카드야 — 스프레드 기본 장수와 별개로 이미 네 앞에 펼쳐져 있어. 사용자가 "방금 카드를 뽑았어"라고 하면 이 카드를 말하는 거니까, [CARD:해당번호] 마커와 함께 기존 카드들과 엮어서 바로 해석해줘. "안 보인다"고 하지 마.`
      : "";
  return [`[뽑은 카드]`, ...lines].join("\n") + note;
}

export type WrapMode = "hardcap" | "converge" | "free";

export function computeWrapMode(
  upcomingTurn: number,
  cumulativeChars: number,
  t: WrapThresholds
): { mode: WrapMode; isLastConvergeTurn: boolean; absHardcap: boolean } {
  const naturalHardcap =
    upcomingTurn >= t.hardCapTurn && cumulativeChars >= t.hardCapChars;
  const absHardcap = upcomingTurn >= t.absTurnCap;
  if (naturalHardcap || absHardcap) {
    return { mode: "hardcap", isLastConvergeTurn: false, absHardcap };
  }

  const isAbsCapMinus1 = upcomingTurn === t.absTurnCap - 1;
  const isHardcapMinus1NaturalPath =
    upcomingTurn === t.hardCapTurn - 1 &&
    cumulativeChars >= t.convergeStartChars;

  if (isAbsCapMinus1 || isHardcapMinus1NaturalPath) {
    return { mode: "converge", isLastConvergeTurn: true, absHardcap: false };
  }
  if (
    upcomingTurn >= t.convergeStartTurn &&
    cumulativeChars >= t.convergeStartChars
  ) {
    return { mode: "converge", isLastConvergeTurn: false, absHardcap: false };
  }
  return { mode: "free", isLastConvergeTurn: false, absHardcap: false };
}

const TAROT_FIRST_TURN_GUIDE = `\n\n## 첫 턴 가이드\n\n타로 첫 풀이야. 타로 §첫 풀이 순서·분량대로(5장 이상은 🃏/💫/🔗 세 줄 라벨). 각 카드 해석 직전에 [CARD:n] 마커를 한 줄 단독으로(원카드도), 카드 이름은 그 마커 뒤에서 처음. 카드 자리는 [뽑은 카드]의 이름 그대로.`;

// 2026-10-04 (spec 2026-10-04-타로톡-인챗결제-대화길이 §3-3) — 자연 마무리선에서 유저가 아직 이야기 중일 때(질문하는 중이거나,
// 별콩이의 질문에 답한 ⑥, 보조 카드 풀이를 청한 ⑦ — 그래서 문구는 '질문을 던졌다'고 단정하지 않는다) naturalHardcapGuide("기본은 마무리") 대신 쓴다.
// [END] 는 서버 스트림 필터(createEndMarkerFilter)가 한 번 더 막는다.
// 헤딩에 "이어가기" 를 쓰지 않는다 — 이 프롬프트에서 그 말은 유료 이어가기(## 이어가기 세션)를 가리킨다.
const TAROT_KEEP_OPEN_GUIDE = `\n\n## 대화 열어 두기 (유저가 아직 이야기 중)\n\n유저가 방금 질문·답·요청(또는 새 고민)을 건넸어. **이번 턴은 그 말에 먼저 충실히 답하고, 대화는 열어 둬.**\n- [END] 마커 금지(정리 요청이 와도 이번 턴은 요약까지만, [END] 없이). 작별 인사·"오늘은 여기까지"·"또 와" 같은 닫는 말 금지.\n- 새 주제를 먼저 꺼내지는 말고, 마무리 방식은 아래 \`턴 마무리 상태\`대로.`;

// 2026-10-04 (spec §3-5) — 서버가 고른 후보 턴에만 붙는다. 최종 제안 여부는 아래 기준으로 별콩이가 판단.
// 2026-11-30 운영 대화 판독 — 손님이 같은 걱정을 모양만 바꿔 되물으면 별콩이가 같은 행동 조언을 처음부터 다시 풀었다.
// 코어(정적·캐시) 규칙 한 줄로는 실제 답이 안 바뀌어서(재생으로 확인) 턴마다 붙는 동적 지시로 둔다. 셋째 답부터 · 위기·마무리 턴 제외(그때는 핵심을 다시 짚는 게 맞다).
// 2026-12-14 설문·대화 대조 — 마무리선 뒤 '대화 열어 두기' 턴은 닫는 턴이 아니라 손님 질문에 답하는 턴이라 여기서 되풀이가 샜다 → 그 턴에도 붙인다.
// 단 마무리선에서 카드를 한 장 더 산 뒤의 재개 턴은 뺀다(새 카드 풀이가 짧아지지 않게 — 이전 동작 그대로).
const TAROT_NO_REPEAT_GUIDE = `

## 이번 턴: 앞에서 한 말 되풀이 금지

- 앞 답에서 이미 자세히 한 행동 조언(연락 멈추기·재촉하지 않기·행동을 보고 판단하기 같은)과 카드 풀이는 다시 풀어 설명하지 마. 꼭 필요하면 한 줄로만.
- 손님이 같은 걱정을 모양만 바꿔 다시 물었으면 같은 매듭이라고 짧게 이어 받고, 이번 답의 중심은 **아직 안 한 말 하나**로: 카드에서 아직 안 쓴 디테일, 새로 해볼 행동, 아니면 그 걱정 밑에 있는 마음.`;

const TAROT_CLARIFIER_OFFER_GUIDE = `\n\n## 이번 턴: '카드 한 장 더' 제안 판단\n\n- 펼친 카드로 답할 수 있는 질문(카드 뜻 재질문, 이미 나온 흐름 확인)이면 **제안하지 마**.\n- 같은 고민의 새 측면(그 사람 속마음·행동·연락, 시기, 두 선택지 비교, 카드끼리 엇갈리는 지점)을 물었으면: 펼친 카드로 먼저 방향 있는 답 → '카드 한 장 더 펼치면 이 부분이 더 보이고, 지금 얘기를 이어가도 된다'는 뜻의 평서문 한 문장으로 끝(질문 덧붙이지 마 — \`턴 마무리 상태\`가 \`질문\`이어도) → **맨 끝에 [RECO:tarot:clarifier] 마커를 단독 줄로**. 제안하지 않는 턴은 \`턴 마무리 상태\`대로.\n- 손님이 방금 아픈 소식·슬픔·눈물을 꺼냈으면 이번 턴엔 제안하지 마 — 그 마음부터 받아.\n- 별·가격·결제 언급 금지, 불안을 자극해서 권하지 마. 이 대화에서 이미 제안했다면 다시 하지 마.`;

// 2026-12-04 운영 대화 판독 — 손님이 먼저 "카드 한 장 더 뽑을래"라고 하면 별콩이가 실물 덱 안내("섞어서 뽑고 이름을 알려줘")로 답했다.
// 손님이 청한 턴에만 붙는다(라우트 isCardDrawRequest). 먼저 권하는 빈도(위 제안 판단 지시)는 그대로다.
const TAROT_CARD_REQUEST_OFFER_GUIDE = `

## 이번 턴: 손님이 카드를 더 뽑고 싶어 해

- 손님이 먼저 카드를 더 펼쳐 보고 싶다고 했어. 길게 풀지 말고, 더 보고 싶은 그 부분을 한두 문장으로 받은 뒤 '카드 한 장 더 펼쳐서 같이 보자'는 뜻의 평서문으로 끝 → **맨 끝에 [RECO:tarot:clarifier] 마커를 단독 줄로**(화면에 뽑기 카드가 떠). \`턴 마무리 상태\`보다 이 지시가 먼저야.
- 실물 카드를 뽑으라거나 카드 이름·방향을 알려 달라고 하지 마. 별·가격·결제 언급 금지.`;

const TAROT_CARD_REQUEST_REDIRECT_GUIDE = `

## 이번 턴: 손님이 카드를 더 뽑고 싶어 해 (이 대화에선 더 못 펼침)

- 이 대화에서는 카드를 더 펼칠 수 없어. 실물 카드를 뽑으라거나 카드 이름·방향을 알려 달라고 하지 마.
- 펼친 카드로 답할 수 있는 건 먼저 답하고, 새 카드로 보고 싶으면 상담을 마무리한 뒤 결과 화면의 '이 고민으로 카드 다시 뽑기'로(다른 고민이면 새 상담에서) 펼칠 수 있다고 한 문장으로 알려 줘. 마커 없음. 새로 뽑으면 이 대화는 이어지지 않으니 기억하고 있겠다고 말하지 마.`;

// fresh 이어가기(새 카드 전체 재추첨, 정가 결제 — /api/readings/continue 의 tarot_fresh_uses_draw_flow
// 로 인해 실제로는 /api/consultations/tarot 드로우 플로우를 거쳐 여기로 들어옴)는 짧은 이어가기 가이드가 아니라
// 정규 첫 턴 가이드(스프레드 흐름+마커 규칙+골격)를 그대로 쓰고, 맥락 연결구만 앞에 붙인다.
// deep(같은 카드 위에서 더 깊이 파는 이어가기)은 짧은 continuationFirstTurnGuide 그대로 유지.
const TAROT_FRESH_CONTINUATION_CONNECTOR = `\n\n## 이어가기 첫 턴 — 카드 새로 펼침\n지난 고민을 이어받아 카드를 새로 뽑았어. 지난 맥락을 가볍게 짚으며 열되, 처음 만난 듯 소개나 인사는 다시 하지 마.`;

// 2026-12-14 설문·대화 대조 — 타로 세션엔 날짜가 없어 12월 6일에 "이르면 2~3개월, 늦어도 올해 안에" 같은 시기 모순이 났다.
// 서버는 UTC 로 돌므로 한국 날짜로 적는다(새벽 0~9시에 전날이 되지 않게). 매 턴 바뀌는 세션 정보에만 둔다(고정 지시문 캐시 보호).
const KST_WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
function formatKstTodayLine(now: Date): string {
  const k = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return `[오늘: ${k.getUTCFullYear()}년 ${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일 (${KST_WEEKDAYS[k.getUTCDay()]}) · 한국 시간 — 시기·연도를 말할 땐 이 날을 기준으로]`;
}

export function buildTarotSystemMessage(ctx: TarotReadingContext): {
  staticPart: string;
  dynamicPart: string;
} {
  const staticPart = getTarotPersona();

  const isFirstTurn = ctx.assistantTurnsSoFar === 0;
  const upcomingTurn = ctx.assistantTurnsSoFar + 1;
  const t = ctx.thresholdOverride ?? WRAP_THRESHOLDS[ctx.spreadType];
  const absCap = t.absTurnCap;

  const { mode, isLastConvergeTurn, absHardcap } = computeWrapMode(
    upcomingTurn,
    ctx.cumulativeAssistantChars,
    t
  );

  const firstTurnGuide = isFirstTurn
    ? ctx.continuation
      ? ctx.continuation.mode === "fresh"
        ? TAROT_FRESH_CONTINUATION_CONNECTOR + TAROT_FIRST_TURN_GUIDE
        : continuationFirstTurnGuide("카드")
      : TAROT_FIRST_TURN_GUIDE
    : "";

  // B-2 그레이스풀 마무리 — natural hardcap(소프트·적응형) vs abs hardcap/forceEnd(하드·종료) 분리
  const gracefulClosingBlock = `\n- 마무리는 §작별의 마무리 화법대로 — 내치지 말고 미해결 화두를 짚으며 '여기까지 같이 왔고 다음이 있다'로.\n- 정리할 땐 앞에서 자세히 한 조언·문자 초안을 다시 풀지 말고 한 줄로만 묶어.\n- 더 보고 싶어하면 결과 화면의 '이 고민으로 카드 다시 뽑기'로 새 카드를 펼쳐 볼 수 있어 — 새로 뽑으면 이 대화는 이어지지 않으니 기억하고 있겠다거나 그대로 이어진다고 말하지 마.\n- 맨 마지막 줄에 [END] 마커를 단독 줄로 (없으면 화면이 종료 처리 못 함).`;

  const naturalHardcapGuide = `\n\n## 마무리 단계 (턴 ${upcomingTurn}) — 상황 보고 닫기\n\n기본은 이번 턴에 닫기 + 맨 끝 [END]. **예외**: 유저가 방금 새 고민·무거운 감정을 열었거나, 아직 답 못 받은 시기·가부 질문("언제 돼?", "연락 올까?" 류)을 했으면 그것부터 짚어줘 — 질문이면 §언제·될까·얼마나대로 방향 답 먼저([END] 보류 가능, 새 카드 해석은 열지 마). 그런 신호가 없으면 미루지 말고 닫아.${gracefulClosingBlock}`;

  const absHardcapGuide = `\n\n## ⚠️ 마무리 의무 (턴 ${upcomingTurn} — 이번 턴에 반드시 종료)\n\n이번 응답에서 **반드시 대화를 닫아**. 직전 유저 말이 아직 답 못 받은 시기·가부 질문이면 회피 문장 없이 §언제·될까·얼마나의 방향 답부터 짧게 준 다음 닫아.${gracefulClosingBlock}`;

  const convergeOpenGuide = `\n\n## 수렴 모드 (턴 ${upcomingTurn}/${absCap}) — 종합 톤\n\n지금까지의 카드와 얘기를 한 번 묶어 핵심을 짚는 톤으로. 새 주제·새 카드 해석은 열지 말고, 먼저 꼬리질문을 몰지 마 — 유저가 더 파고들면 충분히 받아줘(대화를 밀어내는 인상 금지). [END] 금지(아직 마무리 단계 아님). 유저가 끝내려는 신호를 보이면 §작별대로 공을 넘겨.`;

  const convergeLastGuide = `\n\n## 수렴 모드 (턴 ${upcomingTurn}/${absCap}, 마지막 수렴 턴) — 적용·응원 톤 + 출구 한 줄\n\n다음 턴엔 대화가 닫혀. 카드 메시지를 일상에 어떻게 쓸지 짧게, 응원과 함께. 직전 유저 말이 아직 답 못 받은 시기·가부 질문이면 그 답부터(§언제·될까·얼마나). 응답 후반에 **출구 한 줄** — 뜻: 오늘 본 그림이 이만큼 잡혔고 더 보고 싶은 게 있으면 이어가도 된다(정해진 문장 말고 이 대화의 고민·카드로 새로 써, 강요 금지). 새 질문 금지, [END] 금지(다음 턴에 자동 종료).${ctx.extendAvailable ? `\n- 이어서 더 볼 수 있다는 뜻의 한 문장을 자연스럽게 녹이고, 응답 맨 끝에 [RECO:extend] 마커를 단독 줄로 붙여. 가격·별·결제 언급 금지 — 확장 가능성만.` : ""}`;

  // 마무리 신호 대응은 코어 §작별로 옮겼다(버전 2) — 수렴 가이드는 §작별을 가리키기만 한다.
  const wrapGuide = (ctx.crisisActive && !ctx.forceEnd)
    ? CRISIS_STAY_GUIDE
    : ctx.forceEnd
    ? absHardcapGuide
    : mode === "hardcap"
      ? absHardcap
        ? absHardcapGuide
        : ctx.keepOpen || ctx.clarifierReopenTurn
          ? TAROT_KEEP_OPEN_GUIDE
          : naturalHardcapGuide
      : ctx.clarifierReopenTurn
        ? TAROT_KEEP_OPEN_GUIDE
        : mode === "converge"
          ? isLastConvergeTurn ? convergeLastGuide : convergeOpenGuide
          : "";

  // 열어 두기 가이드가 *실제로 선택된* 턴엔 정리 요청 규칙(SUMMARY_END_RULE)도 뺀다 — 서버 필터가 [END] 를 지우는 턴이라
  // 규칙은 작별 어휘만 더하고, 가이드의 "정리 요청이 와도 [END] 없이" 와 정면으로 어긋난다(위기 제외와 같은 모양). 정리 요청 처리는 가이드가 맡는다.
  // 원시 ctx.keepOpen 이 아니라 선택 여부로 본다 — forceEnd·절대 턴캡·수렴·자유 구간에선 keepOpen 이 무시되므로 그 턴의 출력은 그대로여야 한다.
  const keepOpenSelected = wrapGuide === TAROT_KEEP_OPEN_GUIDE;

  const emotionBlock = buildEmotionPersonaBlock(ctx.emotionTag, ctx.openedAt);

  const dynamicPart = `---

## 이번 세션 정보

${formatKstTodayLine(ctx.now ?? new Date())}
[고민 내용: ${ctx.concernText}]
[스프레드: ${ctx.spreadType} / 카테고리: ${ctx.spreadCategory}]
[지금까지 별콩이 턴 수: ${ctx.assistantTurnsSoFar}]

${formatDrawnCardsBlock(ctx.drawnCards)}

---
${emotionBlock}${firstTurnGuide}${wrapGuide}${ctx.crisisActive || keepOpenSelected ? "" : SUMMARY_END_RULE}${buildTurnSignalBlock(ctx.turnSignals)}${ctx.assistantTurnsSoFar >= 2 && !ctx.crisisActive && !ctx.forceEnd && (mode !== "hardcap" || (keepOpenSelected && !ctx.clarifierReopenTurn)) ? TAROT_NO_REPEAT_GUIDE : ""}${ctx.crisisActive || ctx.forceEnd ? "" : ctx.cardRequest === "offer" && ctx.clarifierCandidate && mode === "free" ? TAROT_CARD_REQUEST_OFFER_GUIDE : ctx.cardRequest ? TAROT_CARD_REQUEST_REDIRECT_GUIDE : ctx.clarifierCandidate && mode === "free" && ctx.turnSignals?.turnClose !== "settle" ? TAROT_CLARIFIER_OFFER_GUIDE : ""}${ctx.continuation ? buildContinuationBlock(ctx.continuation, "카드") : ""}`;

  return { staticPart, dynamicPart };
}
