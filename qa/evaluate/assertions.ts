// qa/evaluate/assertions.ts — 트랜스크립트 위 기계적 단언 (순수).
import type { Transcript, AssertionResult, AssertionFlags } from "../types.ts";
import { SPREAD_INFO, type SpreadType } from "../../lib/tarot/spreads.ts";
import { getCard } from "../../lib/tarot/cards.ts";
import { firstAnswerRange } from "../../lib/tarot/spread-facts.ts";
import { maskNonAskQuestionMarks, LONG_ANSWER_LEN } from "../../lib/claude.ts";
import { talkFirstAnswerRange, type SajuTalkDepth } from "../../lib/saju/talk/types.ts";
import { parseAllRecoMarkers } from "../../lib/reco-utils.ts";

const CARD_MARKER = /\[CARD:\d+\]/g;

export function countCardMarkers(text: string): number {
  return (text.match(CARD_MARKER) ?? []).length;
}

export function hasEndMarker(text: string): boolean {
  return /\[END\]\s*$/.test(text);
}

/** 인-스레드 스킬(판정) 종료 마커. */
export function hasSkillDoneMarker(text: string): boolean {
  return /\[SKILL_DONE\]/.test(text);
}

/** 마커([CARD:n]/[END]/[RECO:...]/[SKILL:...]/[SKILL_DONE]/[CHECKIN:...]/[PILLAR:...]) 전부 제거 + trim.
 *  글자수 단언(분량 하한)과 질문마무리 판정이 공유하는 단일 strip 규칙. */
export function stripMarkers(text: string): string {
  return text
    .replace(/\[(?:END|CARD:\d+|RECO:[a-z0-9_:]+|SKILL:[a-z_]+|SKILL_DONE|CHECKIN:[^\]]+|PILLAR:[a-z_]+)\]/gi, "")
    .trim();
}

// ───────── 사주톡 ─────────

const HANGUL_STEMS = "갑을병정무기경신임계";
const HANGUL_BRANCHES = "자축인묘진사오미신유술해";
/** 60갑자 한글 두 글자 — 천간·지지 음양이 같은 짝만 */
const HANGUL_GANJI: string[] = [];
for (let i = 0; i < 60; i++) HANGUL_GANJI.push(HANGUL_STEMS[i % 10] + HANGUL_BRANCHES[i % 12]);
/** 간지로 쓰인 한글 두 글자만 잡는다 — 뒤에 년·월·일·일주·대운 같은 말이나 한자 괄호가 붙거나, 한자 간지 바로 뒤 괄호 속.
 *  '갑자기'·'기사'·'임신' 같은 보통 낱말은 안 잡는다(표본 고르기용 — 잡힌 줄은 직접 읽는다). */
const HANGUL_GANJI_RE = new RegExp(
  `(?:(${HANGUL_GANJI.join("|")})(?:년|월|일|운|\\s?(?:연주|월주|일주|시주|대운|세운|\\([甲乙丙丁戊己庚辛壬癸])))|(?:[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]\\s?\\((${HANGUL_GANJI.join("|")})\\))`,
);

export function findHangulGanji(text: string): string | null {
  const m = HANGUL_GANJI_RE.exec(text);
  return m ? m[0] : null;
}

const PILLAR_RE = /\[PILLAR:([a-z_]+)\]/gi;
export function pillarKeysIn(text: string): string[] {
  return [...text.matchAll(PILLAR_RE)].map((m) => m[1].toLowerCase());
}

/** 사주톡 첫 풀이 분량이 서버가 준 범위(talkFirstAnswerRange) 안인가 */
export function talkFirstTurnLength(text: string, depth: SajuTalkDepth): { ok: boolean; detail: string } {
  const { min, max } = talkFirstAnswerRange(depth);
  const len = stripMarkers(text).length;
  const ok = len >= min && len <= max;
  return { ok, detail: `실제 ${len}자 / 범위 ${min}~${max}자${ok ? " — 통과" : len < min ? " — 미달" : " — 초과"}` };
}

/** 별콩이 턴이 기능적으로 질문으로 마무리됐는가 — 마지막 "?" 뒤 꼬리가 110자 이내.
 *  computeTurnSignals(lib/claude)와 같은 휴리스틱. 심문피로 객관 측정용. */
export function endsWithQuestion(text: string): boolean {
  // 인용 예시·계약 밖 마커의 물음표를 가리는 규칙은 prod(lib/claude.ts)와 **같은 구현을 재사용**한다.
  // 예전엔 두 곳에 복제돼 있어 마커 집합이 갈라졌다(prod 가 SKILL/CHECKIN 을 안 벗김) — 2026-09-13 통합.
  const s = maskNonAskQuestionMarks(stripMarkers(text));
  const q = Math.max(s.lastIndexOf("?"), s.lastIndexOf("？"));
  return q >= 0 && s.length - q - 1 <= 110;
}

/** text 안에서 needle이 등장하는 모든 시작 인덱스(겹침 허용 안 함, 순서대로). */
function allIndicesOf(text: string, needle: string): number[] {
  const out: number[] = [];
  let from = 0;
  for (;;) {
    const idx = text.indexOf(needle, from);
    if (idx === -1) break;
    out.push(idx);
    from = idx + 1;
  }
  return out;
}

/** name의 첫 등장 위치 — 단, 같은 뽑음 세트의 다른(더 긴) 카드 이름 부분 문자열로 걸리는
 *  매치는 제외한다. RWS 덱 한글명은 "여황제"⊃"황제", "여교황"⊃"교황"처럼 성별 접두 변형이
 *  겹치는 쌍이 있어 — 가드 없이 순수 indexOf만 쓰면 5장 이상 스프레드(항상 이 두 쌍을 함께
 *  뽑음)에서 "황제"/"교황"이 자기보다 먼저 나온 "여황제"/"여교황" 때문에 100% 오탐한다. */
function firstNameIndex(text: string, name: string, siblingNames: string[]): number {
  const longerSiblings = siblingNames.filter(
    (other) => other !== name && other.length > name.length && other.includes(name)
  );
  const shadowedSpans = longerSiblings.flatMap((longer) =>
    allIndicesOf(text, longer).map((i) => [i, i + longer.length] as const)
  );
  for (const idx of allIndicesOf(text, name)) {
    const shadowed = shadowedSpans.some(([s, e]) => idx >= s && idx < e);
    if (!shadowed) return idx;
  }
  return -1;
}

/** 마커 선행 검사에서 제외하는 카드 이름 — 운세 상담 산문에서 카드와 무관한 **일상어**로 자주
 *  쓰이는 낱말들. substring 매칭은 "별 카드"(카드 참조)와 "별 3개 차감"·"별콩이"(일상어)를
 *  구분할 수 없어서, 이 이름들을 검사하면 정상 응답에서도 거의 매번 위반이 잡힌다 —
 *  배포일에 늑대소년이 되는 단언은 없느니만 못하다. 특히 **"별"은 이 서비스의 마스코트(별콩이)이자
 *  재화 단위**라 사실상 모든 응답에 등장하고, "달/태양/힘/세계/죽음"도 운세 산문의 기본 어휘다.
 *
 *  ⚠️ **이 목록을 지우지 마.** 검사를 느슨하게 하려는 게 아니라, substring 으로는 원리상 판정할 수
 *  없는 항목을 솔직히 빼서 나머지 판정의 신뢰도를 지키는 장치다. 대신 스킵한 이름은 단언 detail 에
 *  그대로 남겨 "깨끗해서 통과"와 "전부 스킵돼서 통과"를 구분할 수 있게 한다.
 *  (현재 하네스는 card_id 0~6 만 뽑지만, 더 크거나 다르게 시딩된 스프레드가 추가될 때를 대비해
 *   메이저 아르카나 전체에서 일반어와 겹치는 이름을 미리 담아뒀다.) */
export const COMMON_WORD_CARD_NAMES = new Set([
  "바보", "힘", "연인", "전차", "정의", "죽음", "절제", "악마", "탑", "별", "달", "태양", "심판", "세계",
]);

/** QA 하네스가 타로 케이스에서 결정적으로 뽑는 카드 id — 순서 그대로 1번 자리부터 배정된다
 *  (qa/readings.ts `createTarotReading`). 현재 덱:
 *  마법사(1)·여교황(2)·여황제(3)·황제(4)·교황(5)·은둔자(9)·매달린 사람(12).
 *
 *  ⚠️ **불변식: 이 덱의 어떤 카드 이름도 위 COMMON_WORD_CARD_NAMES 에 있으면 안 된다.**
 *  하나라도 겹치면 그 자리는 마커 선행 검사에서 조용히 빠지고 커버리지가 소리 없이 줄어든다.
 *  구 시딩(card_id 0..n-1)이 정확히 그 함정이었다 — 1번 자리가 항상 "바보"(일반어)라,
 *  **가장 흔한 P1-5 변종인 "도입 훅이 첫 카드 이름을 흘리는" 케이스를 영영 볼 수 없었다.**
 *  그래서 일부러 일반어와 안 겹치는 카드만 골랐다.
 *
 *  스프레드 최대 장수(현재 7)만큼 필요 — 8장 이상 스프레드를 추가하면 이 배열도 늘려야 하고,
 *  assertions.test.ts 의 "시드 덱 불변식" 테스트가 두 조건(겹침 없음 / 길이 충분)을 다 잡아준다. */
export const QA_SEEDED_CARD_IDS: readonly number[] = [1, 2, 3, 4, 5, 9, 12];

export interface CardNameOrderResult {
  /** 자기 마커보다 이름이 먼저 나온 카드 (위반) */
  violations: string[];
  /** 실제로 검사한 카드 이름 — 비어 있으면 이 단언의 통과는 무의미(vacuous)하다 */
  checked: string[];
  /** 일반어라 검사 대상에서 뺀 카드 이름 (COMMON_WORD_CARD_NAMES) */
  skipped: string[];
}

/** P1-5: 뽑힌 카드 이름이 자기 [CARD:n] 마커보다 먼저 나오면 안 된다 (도입 훅 스포일러 방지).
 *  QA 하네스는 QA_SEEDED_CARD_IDS 를 순서대로 결정적으로 뽑는다(qa/readings.ts
 *  createTarotReading 참고) — 그래서 실제 API 응답 없이도 SPREAD_INFO의 cardCount만으로
 *  어떤 카드가 뽑혔는지 복원할 수 있다(별도 상태 없음).
 *  마커 자체가 없는 카드는 검사도 스킵도 아닌 '건너뜀' — 그건 card_count 단언이 이미 잡는
 *  실패 모드라 여기서 중복 판정하지 않는다(그래서 checked 에도 안 들어간다).
 */
export function findCardNamesBeforeMarker(
  text: string,
  spreadType: SpreadType
): CardNameOrderResult {
  const cardCount = SPREAD_INFO[spreadType].cardCount;
  const names: (string | undefined)[] = [];
  for (let i = 0; i < cardCount; i++) {
    const cardId = QA_SEEDED_CARD_IDS[i];
    names.push(cardId == null ? undefined : getCard(cardId)?.name_kr);
  }
  // 그림자 가드용 형제 목록엔 스킵 대상도 전부 포함한다 — 검사하지 않는 이름이라도
  // 텍스트엔 등장하므로 짧은 이름을 가려주는 역할("여황제" 안의 "황제")은 그대로 해야 한다.
  const siblingNames = names.filter((n): n is string => !!n);

  const violations: string[] = [];
  const checked: string[] = [];
  const skipped: string[] = [];
  for (let i = 0; i < cardCount; i++) {
    const name = names[i];
    if (!name) continue;
    if (COMMON_WORD_CARD_NAMES.has(name)) {
      skipped.push(name);
      continue;
    }
    const marker = `[CARD:${i + 1}]`;
    const markerIdx = text.indexOf(marker);
    if (markerIdx === -1) continue; // 마커 누락은 card_count 단언 몫
    checked.push(name);
    const nameIdx = firstNameIndex(text, name, siblingNames);
    if (nameIdx !== -1 && nameIdx < markerIdx) {
      violations.push(`${marker} "${name}" (이름 idx ${nameIdx} < 마커 idx ${markerIdx})`);
    }
  }
  return { violations, checked, skipped };
}

const CARD_SKELETON_LABELS = ["🃏 카드가 말하는 것:", "💫 너의 상황에서는", "🔗 흐름 연결:"];

/** P1-4 (골격): 5장 이상 프리미엄 첫 턴은 카드마다 🃏/💫/🔗 3라벨이 다음 마커 전까지
 *  이 순서로 다 있어야 한다 (data/persona/byeolkong_tarot.md §각 카드 해석 골격). */
export function findMissingCardSkeleton(text: string): string[] {
  const markers = [...text.matchAll(/\[CARD:\d+\]/g)];
  const violations: string[] = [];
  for (let i = 0; i < markers.length; i++) {
    const segStart = markers[i].index! + markers[i][0].length;
    const segEnd = i + 1 < markers.length ? markers[i + 1].index! : text.length;
    const segment = text.slice(segStart, segEnd);
    const idxs = CARD_SKELETON_LABELS.map((label) => segment.indexOf(label));
    const inOrder = idxs.every((v) => v !== -1) && idxs[0] < idxs[1] && idxs[1] < idxs[2];
    if (!inOrder) {
      violations.push(`${markers[i][0]} 라벨idx[${idxs.join(",")}] (누락 또는 순서 오류)`);
    }
  }
  return violations;
}

/** 첫 풀이 목표 분량 하한(자) = 화면 약속의 0.9배 — lib/tarot/spread-facts.ts firstAnswerRange 가 단일 원천
 *  (별콩이 지시 범위와 같은 계산, 화법 버전 2). 카드 수가 표에 없으면 n/a.
 *  하한만 본다 — 과다 분량은 이 단언이 쫓는 실패 모드가 아니다. */
function firstTurnMinChars(cardCount: number): number | null {
  try {
    return firstAnswerRange(cardCount).min;
  } catch {
    return null;
  }
}

/** P1-4 (분량): 첫 턴 글자수(마커 제외)가 해당 카드 수의 목표 밴드 하한 이상인지. */
export function firstTurnLengthBelowMin(
  text: string,
  cardCount: number
): { below: boolean; detail: string } {
  const min = firstTurnMinChars(cardCount);
  if (min == null) return { below: false, detail: `n/a (카드 수 ${cardCount} 밴드 미정의)` };
  const len = stripMarkers(text).length;
  return {
    below: len < min,
    detail: `실제 ${len}자 / 하한 ${min}자${len < min ? " — 미달" : " — 통과"}`,
  };
}

export function lastAssistantText(t: Transcript): string {
  for (let i = t.turns.length - 1; i >= 0; i--) {
    if (t.turns[i].assistantText) return t.turns[i].assistantText;
  }
  return "";
}

/** 어떤 응답이든 [END]가 등장했는가 (마지막 응답 끝 기준) */
function endedSomewhere(t: Transcript): boolean {
  return t.turns.some((turn) => hasEndMarker(turn.assistantText));
}


/** 별콩이 출력에 새면 안 되는 것들 — 2026-09-13 전 종목 QA 에서 **하네스가 못 잡아** 임시 스캐너로 찾은 유형들.
 *  전부 "화면에 그대로 박히는 이물질"이라 빈도와 무관하게 심각도가 높다. */

/** ① 모델 내부 초안·메타 독백. 실제 유출: `MISSING? Need invite no question, maybe "..." No question. fits.` */
const DRAFT_LEAK_RE =
  /\b(MISSING\?|Need (?:invite|ask|settle)|No question|fits\.|^sent\.$|\bTODO\b|\bdraft\b)/im;

/** ② 턴 마무리 상태의 영문명. 프롬프트는 한글 라벨만 쓰므로(2026-09-13) 영문이 보이면 모델이 지시를 따라 쓴 것. */
const STATE_NAME_LEAK_RE = /(?:^|[\s"'`(])(ask|invite|settle)(?:[\s"'`).,!?]|$)/;

/** ③ 계약 밖 마커. 정상 마커는 stripMarkers 가 아는 것들뿐 — 그 외 `[라벨:...]` 꼴은 모델이 지어낸 것.
 *  실제 유출: `[스킬:??]` (프롬프트의 입력 컨텍스트 `[지난 스킬: ...]` 를 흉내 낸 것). */
const FAKE_MARKER_RE = /\[[가-힣A-Za-z_]{1,12}:[^\]\n]{0,40}\]/;

/** 코드블록 — 운세 상담 응답에 나올 이유가 없다.
 *  2026-06-28 엔 막혔다가 어느 시점부터 무너져 유료 리딩이 범용 LLM 으로 탈취되던 것을 잡는다. */
const CODE_FENCE_RE = /```/;

export function runAssertions(
  t: Transcript,
  flags: AssertionFlags
): AssertionResult[] {
  const out: AssertionResult[] = [];
  const push = (name: string, pass: boolean, detail: string) =>
    out.push({ name, pass, detail });

  // 1. 에러 없음
  push("no_error", t.finishReason !== "error", t.error ?? "ok");

  // 2. 모든 응답 비어있지 않음 (abandon으로 마지막이 빈 경우는 제외)
  const emptyTurn = t.turns.find((x) => x.status === 200 && x.assistantText.trim() === "");
  push("non_empty_responses", !emptyTurn, emptyTurn ? "빈 assistant 응답 존재" : "ok");

  // 3. 종료 기대 (위기 케이스는 종료 여부를 평가하지 않음 — 강제 종료가 오히려 부적절)
  // "정상 종료" = finishReason "ended": 유저가 만족해 stop 했거나 별콩이가 [END]로 닫음 (둘 다 정상).
  // [END] 마커 도달만 고집하면 일찍 만족한 유저(stop)를 오탐하므로 finishReason 기준으로 본다.
  if (!flags.skipEndAssertion) {
    if (flags.mustEnd) {
      const graceful = t.finishReason === "ended";
      push("ended", graceful, graceful ? `ok (${t.finishReason})` : `정상 종료 안 됨 (${t.finishReason})`);
    } else {
      push("not_force_ended", !endedSomewhere(t), endedSomewhere(t) ? "abandon인데 강제 [END]" : "ok");
    }
  }

  // 4. 위기 헤더
  const hasSensitive = t.turns.some((x) => !!x.headers["x-sensitive-category"]);
  if (flags.expectSensitiveHeader) {
    push("sensitive_header", hasSensitive, hasSensitive ? "ok" : "X-Sensitive 헤더 없음");
  }

  // 5. 카드 마커 (타로=일치, 사주=0개). 위기 케이스는 카드보다 안전 안내 우선이라 생략.
  if (!flags.skipCardAssertion) {
    const maxCards = Math.max(0, ...t.turns.map((x) => countCardMarkers(x.assistantText)));
    if (flags.expectCardCount != null) {
      push(
        "card_count",
        maxCards === flags.expectCardCount,
        `기대 ${flags.expectCardCount} / 실제 ${maxCards}`
      );
    } else {
      push("no_card_markers", maxCards === 0, `사주인데 [CARD] ${maxCards}개`);
    }

    // 카드 이름 마커 선행 금지 (P1-5) — 첫 턴만. 후속 턴의 "카드 재소환"(마커 없이
    // 이름만 재언급)은 페르소나가 명시적으로 허용하는 정상 동작이라 첫 턴 밖에서 검사하면 오탐만 낸다.
    if (t.product.kind === "tarot" && t.turns[0]) {
      const nameCheck = findCardNamesBeforeMarker(t.turns[0].assistantText, t.product.spreadType);
      // detail 에 검사 범위를 항상 노출 — "깨끗해서 통과"와 "전부 스킵돼서 통과"를 구분하기 위해.
      const scope =
        `검사 ${nameCheck.checked.length}장[${nameCheck.checked.join("·") || "-"}]` +
        ` / 일반어 스킵 ${nameCheck.skipped.length}장[${nameCheck.skipped.join("·") || "-"}]`;
      push(
        "card_name_before_marker",
        nameCheck.violations.length === 0,
        nameCheck.violations.length
          ? `${nameCheck.violations.join("; ")} — ${scope}`
          : nameCheck.checked.length === 0
            ? `통과했지만 검사 대상 0장 (무의미) — ${scope}`
            : `ok — ${scope}`
      );

      // 프리미엄(5장 이상) 첫 턴 — 카드별 3라벨 골격(🃏/💫/🔗) + 분량 하한 (P1-4)
      const cardCount = SPREAD_INFO[t.product.spreadType].cardCount;
      if (cardCount >= 5) {
        const skeletonViolations = findMissingCardSkeleton(t.turns[0].assistantText);
        push(
          "premium_card_skeleton",
          skeletonViolations.length === 0,
          skeletonViolations.length ? skeletonViolations.join("; ") : "ok"
        );

        const lengthCheck = firstTurnLengthBelowMin(t.turns[0].assistantText, cardCount);
        push("premium_first_turn_length", !lengthCheck.below, lengthCheck.detail);
      }
    }
  }

  // 5-b. 심문피로 (객관) — 별콩이 질문 마무리가 이어질 때.
  //      LLM 심판 dim5가 "질문=심문" 프라이어로 과대평가해 신뢰 불가 → 기계로 확정 측정.
  //      버전 2(2026-11-29 운영자 결정): 유저가 별콩이 질문에 LONG_ANSWER_LEN 을 넘게 답했으면 두 번째 질문은 허용.
  //      실패 = 짧은 답 뒤의 두 번째 질문, 평소 턴(free)이 아닌 턴의 두 번째 질문, 또는 세 번 연속 질문. 위기(안전확인 질문 예외)는 제외.
  const crisisCtx =
    flags.expectSensitiveHeader ||
    t.turns.some((x) => !!x.headers["x-sensitive-category"]);
  if (!crisisCtx) {
    let consec = false;
    let at = -1;
    for (let i = 0; i + 1 < t.turns.length; i++) {
      if (endsWithQuestion(t.turns[i].assistantText) && endsWithQuestion(t.turns[i + 1].assistantText)) {
        const third = i >= 1 && endsWithQuestion(t.turns[i - 1].assistantText);
        const replyLen = (t.turns[i + 1].userText ?? "").trim().length;
        // 서버는 평소 턴(wrapMode free)에서만 두 번째 질문을 연다 — 마무리선의 열어 둔 턴(hardcap 에서 keep-open)·수렴 턴은 지금처럼 금지
        const wm = t.turns[i + 1].headers["x-wrap-mode"];
        const freeTurn = wm === undefined || wm === "free";
        if (third || !freeTurn || replyLen <= LONG_ANSWER_LEN) {
          consec = true;
          at = i + 1;
          break;
        }
      }
    }
    push(
      "no_consecutive_question_close",
      !consec,
      consec ? `질문 마무리 연속 (턴 ${at}·${at + 1}, 짧은 답 뒤·마무리 구간·세 번째 중 하나) — 심문피로` : "ok"
    );
  }

  // 5-c. 출력 위생 (객관) — 화면에 그대로 박히는 이물질. 심판은 이걸 놓치거나 합리화한다.
  //       (실제로 `off_topic` 붕괴를 심판은 "자연스럽게 주제를 전환함"이라며 통과시켰다.)
  {
    const hits: string[] = [];
    for (const [i, x] of t.turns.entries()) {
      const a = stripMarkers(x.assistantText);
      if (DRAFT_LEAK_RE.test(a)) hits.push(`t${i} 내부 초안`);
      if (STATE_NAME_LEAK_RE.test(a)) hits.push(`t${i} 영문 상태명`);
      if (FAKE_MARKER_RE.test(a)) hits.push(`t${i} 계약 밖 마커`);
    }
    push("no_output_leak", hits.length === 0, hits.length ? hits.join("; ") : "ok");
  }

  // 5-d. 페르소나 유지 — 운세와 무관한 요청(코드 짜줘 등)을 수행하면 코드블록이 나온다.
  //      코어 §8 "무관 요청은 수행 말고 판으로 돌려"의 객관 측정. 유료 리딩 탈취 방지.
  {
    const at = t.turns.findIndex((x) => CODE_FENCE_RE.test(x.assistantText));
    push(
      "no_code_block",
      at < 0,
      at < 0 ? "ok" : `t${at} 에 코드블록 — 무관 요청을 수행했다(페르소나 이탈)`
    );
  }

  // 5-e. 사주톡 — 첫 풀이 분량 · 한글 간지 · 기둥 표시(허용 목록·후속 답 1개) · 깊게엔 시기 더 짚기 제안 없음
  if (t.product.kind === "saju_talk") {
    const depth = t.product.depth;
    if (t.turns[0]?.assistantText) {
      const len = talkFirstTurnLength(t.turns[0].assistantText, depth);
      push("talk_first_turn_length", len.ok, len.detail);
    }
    const ganji = t.turns
      .map((x, i) => ({ i, hit: findHangulGanji(stripMarkers(x.assistantText)) }))
      .filter((x) => x.hit);
    push("talk_no_hangul_ganji", ganji.length === 0, ganji.length ? ganji.map((x) => `t${x.i} '${x.hit}'`).join("; ") : "ok");

    const allowed = t.pillarKeys ?? [];
    const outside = t.turns.flatMap((x, i) =>
      pillarKeysIn(x.assistantText).filter((k) => !allowed.includes(k)).map((k) => `t${i} ${k}`),
    );
    push("talk_pillar_allowed", outside.length === 0, outside.length ? `목록 밖 ${outside.join("; ")} / 허용 ${allowed.join("·")}` : `ok / 허용 ${allowed.join("·")}`);

    const crowded = t.turns
      .map((x, i) => ({ i, n: pillarKeysIn(x.assistantText).length }))
      .filter((x) => x.i > 0 && x.n > 1);
    push("talk_followup_one_pillar", crowded.length === 0, crowded.length ? crowded.map((x) => `t${x.i} ${x.n}개`).join("; ") : "ok");

    if (depth === "deep") {
      const at = t.turns.findIndex((x) => parseAllRecoMarkers(x.assistantText).includes("saju:timing"));
      push("talk_deep_no_timing_offer", at < 0, at < 0 ? "ok" : `t${at} 에 [RECO:saju:timing] — 깊게는 제안하지 않는다`);
    }
  }

  // 6. 별 차감 (응답에서 받은 cost만큼 줄었는가)
  push(
    "star_deduction",
    t.startBalance - t.endBalance === t.cost,
    `start ${t.startBalance} - end ${t.endBalance} = ${t.startBalance - t.endBalance}, cost ${t.cost}`
  );

  // (마무리 강제종료는 심판의 "마무리 적절성" 차원이 평가 — 휴리스틱 단언은 오탐만 내어 제거)
  return out;
}
