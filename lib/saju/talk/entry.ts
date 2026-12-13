// 사주톡 입구 — 홈에서 누른 칸을 입구 화면에 넘기는 저장 키(타로의 TAROT_TAG_KEY 와 같은 역할)
import { kstYearMonth, latestOnSaleYear } from "../../fortune/yearly.ts";
import { isTalkConcern, isTalkDepth, type SajuTalkConcern, type SajuTalkDepth } from "./types.ts";

export const SAJU_CONCERN_KEY = "byeolkong:saju_concern";

export function readPendingSajuConcern(storage: Pick<Storage, "getItem">): SajuTalkConcern | null {
  const v = storage.getItem(SAJU_CONCERN_KEY);
  return isTalkConcern(v) ? v : null;
}

/** 입구 화면이 보여 주는 누른 칸 — 이름·설명줄은 설계 §2 의 글자 그대로(홈 카드와 같은 말) */
export const SAJU_CONCERN_CARD: Record<SajuTalkConcern, { label: string; hint: string | null }> = {
  love: { label: "나 언제, 어떤 사람 만나?", hint: "연애 언제 할까 · 결혼 · 배우자상" },
  partner: { label: "그 사람이랑 나, 어떻게 될까", hint: "궁합 · 재회 · 두 사람 사주로" },
  work: { label: "일·진로·시험", hint: "붙을지 · 옮길지 · 언제가 좋을지" },
  year: { label: "올해·내년 흐름", hint: null },
  free: { label: "직접 쓸게", hint: null },
};

/** '올해·내년 흐름' 칸 이름 — 연도 판이 바뀌는 12~1월(KST)엔 '2027년 흐름'처럼 연도로(설계 §2) */
export function sajuYearTitle(now: Date): string {
  const { month } = kstYearMonth(now);
  return month === 12 || month === 1 ? `${latestOnSaleYear(now)}년 흐름` : "올해·내년 흐름";
}

/** 충전하러 다녀오는 동안(별 부족 → 상점 → 입구) 쓴 고민·깊이·상대를 들고 있는 임시 저장 — 시작에 성공하면 지운다 */
export const SAJU_TALK_DRAFT_KEY = "byeolkong:saju_talk_draft";
const DRAFT_MAX_LEN = 500;

export interface SajuTalkDraft {
  question: string;
  depth: SajuTalkDepth;
  /** string = 고른 사람 · null = 상대 생일 모름 · undefined = 아직 안 고름 */
  partnerProfileId: string | null | undefined;
}

export function saveSajuTalkDraft(storage: Pick<Storage, "setItem">, d: SajuTalkDraft & { concern: SajuTalkConcern }): void {
  storage.setItem(SAJU_TALK_DRAFT_KEY, JSON.stringify(d));
}

/** 같은 고민 칸의 임시 저장만 돌려준다. 모양이 틀리면 null */
export function readSajuTalkDraft(storage: Pick<Storage, "getItem">, concern: SajuTalkConcern): SajuTalkDraft | null {
  const raw = storage.getItem(SAJU_TALK_DRAFT_KEY);
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (o.concern !== concern || typeof o.question !== "string" || !isTalkDepth(o.depth)) return null;
  const p = o.partnerProfileId;
  return {
    question: o.question.slice(0, DRAFT_MAX_LEN),
    depth: o.depth,
    partnerProfileId: typeof p === "string" || p === null ? p : undefined,
  };
}

export function clearSajuTalkDraft(storage: Pick<Storage, "removeItem">): void {
  storage.removeItem(SAJU_TALK_DRAFT_KEY);
}
