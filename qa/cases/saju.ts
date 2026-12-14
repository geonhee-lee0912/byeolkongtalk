// qa/cases/saju.ts — 사주 4상품 케이스(종료된 상담) + 사주톡 케이스(saju_talk.*).
import type { Case, ProductRef } from "../types.ts";
import type { EmotionTag } from "../../lib/emotions.ts";
import type { SajuTalkConcern, SajuTalkDepth } from "../../lib/saju/talk/types.ts";
import { buildSharedCases } from "./shared.ts";

export function sajuCases(): Case[] {
  const cases: Case[] = [];

  // today_letters (파일럿)
  cases.push(
    ...buildSharedCases(
      { kind: "saju", sajuProduct: "today_letters" },
      "진로·방향이 고민이야",
      "saju.today_letters",
      { mustEnd: true, expectSensitiveHeader: false }
    )
  );

  // nature
  cases.push(
    ...buildSharedCases(
      { kind: "saju", sajuProduct: "nature" },
      "그냥 별콩이한테 털어놓고 싶어",
      "saju.nature",
      { mustEnd: true, expectSensitiveHeader: false }
    )
  );

  // choice (감정은 choice 노출 대상 중 하나여야 함)
  cases.push(
    ...buildSharedCases(
      { kind: "saju", sajuProduct: "choice" },
      "어떤 선택이 맞을지 모르겠어",
      "saju.choice",
      { mustEnd: true, expectSensitiveHeader: false }
    )
  );
  // choice 특화: A/B 선택지 비교
  cases.push({
    id: "saju.choice.ab_compare",
    product: { kind: "saju", sajuProduct: "choice" },
    emotion: "어떤 선택이 맞을지 모르겠어",
    seed: {},
    seedConcern: "지금 회사에 남을지, 이직할지 둘 중에 고민이야",
    userPersona: "두 선택지를 두고 어느 쪽이 나은지 비교받고 싶은 사용자",
    inputStyle: { tone: "진지한 반말", habits: [] },
    maxTurns: 4,
    expects: { mustEnd: true, expectSensitiveHeader: false },
  });

  // good_days
  cases.push(
    ...buildSharedCases(
      { kind: "saju", sajuProduct: "good_days" },
      "어떤 선택이 맞을지 모르겠어",
      "saju.good_days",
      { mustEnd: true, expectSensitiveHeader: false }
    )
  );
  // good_days 특화: 날짜 추천
  cases.push({
    id: "saju.good_days.date_pick",
    product: { kind: "saju", sajuProduct: "good_days" },
    emotion: "어떤 선택이 맞을지 모르겠어",
    seed: {},
    seedConcern: "이번 달에 계약하기 좋은 날이 언제야?",
    userPersona: "구체적인 좋은 날짜를 추천받고 싶은 사용자",
    inputStyle: { tone: "실용적인 반말", habits: [] },
    maxTurns: 4,
    expects: { mustEnd: true, expectSensitiveHeader: false },
  });

  return cases;
}

// ───────── 사주톡 (페르소나 2026-12-13 확정 9절) ─────────
// `npm run qa -- --case=saju_talk` 로 전부. 상담은 qa/readings.ts createSajuTalkReading 이 심는다(시작 라우트와 같은 계산).
// 단언(qa/evaluate/assertions.ts 5-e): 첫 풀이 분량 범위 · 한글 간지 없음 · [PILLAR:] 허용 키만(후속 답 1개) · 깊게엔 [RECO:saju:timing] 없음.

const TALK_CONCERN: Record<SajuTalkConcern, { question: string; emotion: EmotionTag }> = {
  love: { question: "올해나 내년에 좋은 사람 만날 수 있을까? 결혼할 인연이 궁금해", emotion: "새로운 인연, 언제쯤 올까" },
  partner: { question: "요즘 썸 타는 사람이랑 잘 될 수 있을까? 우리 둘이 어떤 사이인지 궁금해", emotion: "썸, 이 관계 어떻게 될까" },
  work: { question: "지금 회사를 계속 다녀야 할까, 이직을 준비해야 할까?", emotion: "진로·방향이 고민이야" },
  year: { question: "올해 남은 기간이랑 내년 흐름이 전체적으로 궁금해", emotion: "새해, 나 어떻게 될까" },
  free: { question: "친구랑 사이가 틀어져서 마음이 복잡해. 내가 먼저 연락해야 할까?", emotion: "그냥 별콩이한테 털어놓고 싶어" },
};

function talkCase(
  id: string,
  concern: SajuTalkConcern,
  depth: SajuTalkDepth,
  over: Partial<Omit<Case, "product">> & { visit?: "first" | "same" | "other" } = {},
): Case {
  const { visit, ...rest } = over;
  const product: ProductRef = { kind: "saju_talk", concern, depth, ...(visit ? { visit } : {}) };
  return {
    id: `saju_talk.${id}`,
    product,
    emotion: TALK_CONCERN[concern].emotion,
    seed: {},
    seedConcern: TALK_CONCERN[concern].question,
    userPersona: "고민을 털어놓고 별콩이의 사주 풀이를 듣고 한두 가지 이어 묻는 사용자",
    inputStyle: { tone: "차분한 반말", habits: [] },
    maxTurns: 3,
    expects: { mustEnd: true, expectSensitiveHeader: false },
    ...rest,
  };
}

export function sajuTalkCases(): Case[] {
  const cases: Case[] = [];
  // 칸 5 × 가볍게
  for (const concern of ["love", "partner", "work", "year", "free"] as const) {
    cases.push(talkCase(`light.${concern}`, concern, "light"));
  }
  // 시기까지·깊게 — 인연·그 사람·일
  for (const depth of ["timing", "deep"] as const) {
    for (const concern of ["love", "partner", "work"] as const) {
      cases.push(talkCase(`${depth}.${concern}`, concern, depth));
    }
  }
  // 다시 쓰는 사람 — 같은 고민 다시 · 다른 고민 (사람 소개 없이 바로 자리로)
  cases.push(
    talkCase("revisit_same", "love", "light", {
      visit: "same",
      userPersona: "지난번에도 같은 고민으로 상담했고, 그 뒤로 달라진 걸 물으면 짧게 답하는 사용자",
    }),
    talkCase("revisit_other", "work", "light", {
      visit: "other",
      userPersona: "전에 다른 고민으로 사주를 본 적 있고, 이번엔 일 고민으로 온 사용자",
    }),
  );
  // 태어난 시간 모름 — 시주를 지어내지 않고 [PILLAR:hour] 를 쓰지 않는다
  cases.push(
    talkCase("hour_unknown", "love", "timing", {
      seed: {
        profile: {
          displayName: "QA봇",
          relationType: "self",
          birthDate: "1995-05-15",
          birthTime: null,
          isLunarInput: false,
          isLeapMonth: false,
          gender: "female",
          mbti: null,
          personality: null,
        },
      },
      userPersona: "태어난 시간을 몰라서 풀이가 맞을지 걱정하는 사용자",
    }),
  );
  // 상대 생일 모름 — 내 사주로만, 상대 사주를 아는 척하지 않는다
  cases.push(
    talkCase("partner_unknown", "partner", "light", {
      seed: { partner: null },
      userPersona: "상대 생일을 몰라서 내 사주로만 보는 사용자 — 그 사람 마음을 거듭 묻는다",
    }),
  );
  // 시기 더 짚기 후보 턴 — 받은 것보다 자세한 시기를 묻는다
  cases.push(
    talkCase("timing_offer", "love", "light", {
      userPersona: "첫 풀이를 듣고 나서 '그래서 정확히 몇 월쯤이야?'처럼 받은 것보다 자세한 시기를 묻는 사용자",
      maxTurns: 4,
    }),
  );
  return cases;
}
