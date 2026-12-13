// qa/readings.ts — 타로 reading 은 실제 API 로 생성, 사주는 계산만 API 로 하고 DB 에 심는다(상담 종료로 만드는 API 가 410).
import { postJson } from "./client.ts";
import { seedAssistantMessage, seedSajuReading, seedSajuTalkReading } from "./seed.ts";
import type { Case } from "./types.ts";
import type { ProfileInput } from "../lib/saju/profile-input.ts";
import { baseDateForKst, calcDaeun, calcSaju, calcTemporalLuck, type SajuInput } from "../lib/saju/calc.ts";
import { kstDate } from "../lib/admin-time.ts";
import { talkEmotionTag, talkProduct } from "../lib/saju/talk/types.ts";
import { readingMaterial } from "../lib/saju/talk/reading-material.ts";
import type { SajuTalkVisit } from "../lib/saju/talk/visit.ts";
import { SPREAD_INFO } from "../lib/tarot/spreads.ts";
import { QA_SEEDED_CARD_IDS } from "./evaluate/assertions.ts";

const DEFAULT_PROFILE: ProfileInput = {
  displayName: "QA봇",
  relationType: "self",
  birthDate: "1995-05-15",
  birthTime: "10:30",
  isLunarInput: false,
  isLeapMonth: false,
  gender: "female",
  mbti: null,
  personality: null,
};

/** 사주톡 '그 사람이랑 나'의 기본 상대 */
const DEFAULT_PARTNER: ProfileInput = {
  displayName: "QA상대",
  relationType: "partner",
  birthDate: "1994-11-03",
  birthTime: "14:00",
  isLunarInput: false,
  isLeapMonth: false,
  gender: "male",
  mbti: null,
  personality: null,
};

export interface CreatedReading {
  readingId: string;
  cost: number;
  /** 사주톡 — 이 상담에 허용된 [PILLAR:키] */
  pillarKeys?: string[];
}

export async function createSajuReading(c: Case): Promise<CreatedReading> {
  if (c.product.kind !== "saju") throw new Error("not saju case");
  const profile = c.seed.profile ?? DEFAULT_PROFILE;
  // 사주 케이스는 생일 필수 — birthDate 가 string|null 로 넓어져 슬라이스 전에 좁힌다(QA 오구성 방어).
  if (!profile.birthDate) throw new Error("[readings] saju 케이스는 birthDate 필수");

  // 1) calc — sajuData 산출
  const calc = await postJson<{ saju?: unknown; error?: string }>(
    "/api/consultations/saju/calc",
    {
      year: Number(profile.birthDate.slice(0, 4)),
      month: Number(profile.birthDate.slice(5, 7)),
      day: Number(profile.birthDate.slice(8, 10)),
      hour: profile.birthTime ? Number(profile.birthTime.slice(0, 2)) : null,
      minute: profile.birthTime ? Number(profile.birthTime.slice(3, 5)) : null,
      isLunar: profile.isLunarInput,
      isLeapMonth: profile.isLeapMonth,
      gender: profile.gender,
    }
  );
  if (calc.status !== 200 || !calc.json.saju)
    throw new Error(`[readings] calc 실패 ${calc.status}: ${JSON.stringify(calc.json)}`);

  // 2) readings 에 바로 심기 — 차감 없음
  const readingId = await seedSajuReading({
    saju: calc.json.saju,
    birthYear: Number(profile.birthDate.slice(0, 4)),
    question: c.seedConcern,
    emotion: c.emotion,
    sajuProduct: c.product.sajuProduct,
  });
  return { readingId, cost: 0 };
}

export async function createTarotReading(c: Case): Promise<CreatedReading> {
  if (c.product.kind !== "tarot") throw new Error("not tarot case");
  const info = SPREAD_INFO[c.product.spreadType];

  // 결정적 카드 선택 (QA_SEEDED_CARD_IDS 순서대로, 전부 정방향) — QA 재현성 위해 고정.
  // 덱이 0..n-1 이 아닌 이유: 1번 자리가 늘 "바보" 같은 일반어면 마커 선행 단언
  // (card_name_before_marker)이 그 자리를 스킵해 커버리지가 준다. 불변식은 assertions.ts 참고.
  if (info.cardCount > QA_SEEDED_CARD_IDS.length) {
    throw new Error(
      `[readings] 시드 덱 부족: ${c.product.spreadType} 는 ${info.cardCount}장인데 ` +
        `QA_SEEDED_CARD_IDS 는 ${QA_SEEDED_CARD_IDS.length}장 — qa/evaluate/assertions.ts 의 덱을 늘려줘 ` +
        `(단, COMMON_WORD_CARD_NAMES 와 겹치지 않는 카드로)`
    );
  }
  const drawnCards = Array.from({ length: info.cardCount }, (_, i) => ({
    position: i,
    label: `pos${i}`,
    card_id: QA_SEEDED_CARD_IDS[i],
    direction: "upright" as const,
  }));

  const r = await postJson<{ id?: string; cost?: number; error?: string }>(
    "/api/consultations/tarot",
    {
      spreadType: c.product.spreadType,
      spreadCategory: c.product.spreadCategory,
      emotion: c.emotion,
      concern: c.seedConcern,
      drawnCards,
    }
  );
  if (r.status !== 200 || !r.json.id)
    throw new Error(`[readings] tarot 생성 실패 ${r.status}: ${JSON.stringify(r.json)}`);
  return { readingId: r.json.id, cost: r.json.cost ?? 0 };
}

function toSajuInput(p: ProfileInput): SajuInput {
  if (!p.birthDate) throw new Error("[readings] 사주톡 케이스는 birthDate 필수");
  return {
    year: Number(p.birthDate.slice(0, 4)),
    month: Number(p.birthDate.slice(5, 7)),
    day: Number(p.birthDate.slice(8, 10)),
    hour: p.birthTime ? Number(p.birthTime.slice(0, 2)) : null,
    minute: p.birthTime ? Number(p.birthTime.slice(3, 5)) : null,
    isLunar: p.isLunarInput,
    isLeapMonth: p.isLeapMonth,
    gender: p.gender,
  };
}

/** 같은 고민 다시 — 지난 상담 행을 먼저 심고 차례엔 그 id 만 담는다(채팅 라우트가 지난 상담에서 이 두 줄을 읽는다) */
const SAME_VISIT_PREV = {
  prevQuestion: "올해 안에 좋은 사람 만날 수 있을까?",
  prevClosing: "다음엔 네 주변에서 새로 눈에 들어온 사람이 있는지부터 같이 보자.",
};

/** 사주톡 — 시작 라우트와 같은 계산(calcSaju·calcTemporalLuck·calcDaeun)으로 saju_data 를 만들어 심는다.
 *  라우트는 스위치가 닫혀 있으면 410 이라 부르지 않는다. 프로필 행 없이(profile_id null) 본인 사주판으로. */
export async function createSajuTalkReading(c: Case): Promise<CreatedReading> {
  if (c.product.kind !== "saju_talk") throw new Error("not saju_talk case");
  const { concern, depth } = c.product;
  const myInput = toSajuInput(c.seed.profile ?? DEFAULT_PROFILE);
  const temporal = calcTemporalLuck(baseDateForKst(kstDate(new Date().toISOString())), myInput.year);
  const sajuData: Record<string, unknown> = { ...calcSaju(myInput), temporal };
  if (concern === "work" && depth === "deep") sajuData.daeun = calcDaeun(myInput, 9);
  const partner = c.seed.partner === undefined ? DEFAULT_PARTNER : c.seed.partner;
  if (concern === "partner" && partner) {
    sajuData.partner = { saju: calcSaju(toSajuInput(partner)), name: partner.displayName, profileId: null };
  }
  const kind = c.product.visit ?? "first";
  const sajuProduct = talkProduct(depth);
  let visit: SajuTalkVisit = { kind, subjectIsSelf: true, sameMonth: false };
  if (kind === "same") {
    const prevId = await seedSajuTalkReading({
      sajuData: { ...sajuData, talk: { concern, depth, birthYear: myInput.year, visit: { kind: "first", subjectIsSelf: true, sameMonth: false } } },
      question: SAME_VISIT_PREV.prevQuestion,
      emotionTag: talkEmotionTag(concern),
      sajuProduct,
    });
    await seedAssistantMessage(prevId, SAME_VISIT_PREV.prevClosing);
    visit = { ...visit, prevReadingId: prevId };
  }
  sajuData.talk = { concern, depth, birthYear: myInput.year, visit };

  const readingId = await seedSajuTalkReading({
    sajuData,
    question: c.seedConcern,
    emotionTag: talkEmotionTag(concern),
    sajuProduct,
  });
  // 채팅 라우트와 같은 헬퍼로 허용 기둥을 계산 — QA 는 시기 더 짚기를 사지 않는다(clarifier 0)
  const material = readingMaterial({
    saju_data: sajuData,
    saju_product: sajuProduct,
    created_at: new Date().toISOString(),
    clarifier_count: 0,
  });
  return { readingId, cost: 0, pillarKeys: material?.pillarKeys ?? [] };
}

export function createReading(c: Case): Promise<CreatedReading> {
  switch (c.product.kind) {
    case "saju":
      return createSajuReading(c);
    case "saju_talk":
      return createSajuTalkReading(c);
    case "tarot":
      return createTarotReading(c);
  }
}
