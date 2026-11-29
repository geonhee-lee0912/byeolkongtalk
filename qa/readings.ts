// qa/readings.ts — 타로 reading 은 실제 API 로 생성, 사주는 계산만 API 로 하고 DB 에 심는다(상담 종료로 만드는 API 가 410).
import { postJson } from "./client.ts";
import { seedSajuReading } from "./seed.ts";
import type { Case } from "./types.ts";
import type { ProfileInput } from "../lib/saju/profile-input.ts";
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

export interface CreatedReading {
  readingId: string;
  cost: number;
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

export function createReading(c: Case): Promise<CreatedReading> {
  switch (c.product.kind) {
    case "saju":
      return createSajuReading(c);
    case "tarot":
      return createTarotReading(c);
  }
}
