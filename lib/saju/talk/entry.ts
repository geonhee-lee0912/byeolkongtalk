// 사주톡 입구 — 홈에서 누른 칸을 입구 화면에 넘기는 저장 키(타로의 TAROT_TAG_KEY 와 같은 역할)
import { kstYearMonth, latestOnSaleYear } from "../../fortune/yearly.ts";
import { isTalkConcern, isTalkDepth, type SajuTalkConcern, type SajuTalkDepth } from "./types.ts";

export const SAJU_CONCERN_KEY = "byeolkong:saju_concern";

export function readPendingSajuConcern(storage: Pick<Storage, "getItem">): SajuTalkConcern | null {
  const v = storage.getItem(SAJU_CONCERN_KEY);
  return isTalkConcern(v) ? v : null;
}

/** 보관함·제목이 쓰는 고민 칸 이름(설계 §2). 화면의 이름·설명·그림은 홈 칸(lib/home/home-layout)이 원천 */
export const SAJU_CONCERN_CARD: Record<SajuTalkConcern, { label: string }> = {
  love: { label: "나 언제, 어떤 사람 만나?" },
  partner: { label: "그 사람이랑 나, 어떻게 될까" },
  work: { label: "일·진로·시험" },
  year: { label: "올해·내년 흐름" },
  free: { label: "직접 쓸게" },
};

/** '올해·내년 흐름' 칸 이름 — 연도 판이 바뀌는 12~1월(KST)엔 '2027년 흐름'처럼 연도로(설계 §2) */
export function sajuYearTitle(now: Date): string {
  const { month } = kstYearMonth(now);
  return month === 12 || month === 1 ? `${latestOnSaleYear(now)}년 흐름` : "올해·내년 흐름";
}

/** 고민 글 길이 — 10자부터 ②로(타로 고민 적기와 같다), 500자까지 */
export const SAJU_TALK_MIN_LEN = 10;
export const SAJU_TALK_MAX_LEN = 500;

/** ① 고민 적기 → ② 풀이 고르기, 그리고 충전하러 다녀오는 동안 쓴 고민·깊이·상대를 들고 있는 임시 저장 — 시작에 성공하면 지운다 */
export const SAJU_TALK_DRAFT_KEY = "byeolkong:saju_talk_draft";

export interface SajuTalkDraft {
  question: string;
  /** null = 아직 안 고름(①에서 막 넘어옴) */
  depth: SajuTalkDepth | null;
  /** string = 고른 사람 · null = 상대 생일 모름 · undefined = 아직 안 고름 */
  partnerProfileId: string | null | undefined;
  /** 누구 사주로 볼지(혼자 보는 고민) — 없으면 내 사주 */
  subjectProfileId?: string;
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
  if (o.concern !== concern || typeof o.question !== "string" || (o.depth !== null && !isTalkDepth(o.depth))) return null;
  const p = o.partnerProfileId;
  return {
    question: o.question.slice(0, SAJU_TALK_MAX_LEN),
    depth: o.depth === null ? null : o.depth,
    partnerProfileId: typeof p === "string" || p === null ? p : undefined,
    ...(typeof o.subjectProfileId === "string" && o.subjectProfileId ? { subjectProfileId: o.subjectProfileId } : {}),
  };
}

export function clearSajuTalkDraft(storage: Pick<Storage, "removeItem">): void {
  storage.removeItem(SAJU_TALK_DRAFT_KEY);
}
