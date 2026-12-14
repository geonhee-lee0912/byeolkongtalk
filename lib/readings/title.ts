// lib/readings/title.ts — 보관함(/readings) 상담 카드의 제목·사주톡 서브텍스트(순수 · 클라 공용).
// 저장된 고민 키(emotion_tag)를 그대로 보이지 않고 화면 이름으로 바꾼다 — 저장 키는 그대로(기록·집계가 갈라지지 않게).
import { emotionLabel } from "../emotions.ts";
import { SAJU_CONCERN_CARD } from "../saju/talk/entry.ts";
import { concernFromTag, depthFromProduct, depthLabel, type SajuTalkConcern } from "../saju/talk/types.ts";

const FALLBACK = "고민 상담";

/** 사주톡 제목 — 입구 칸 이름. 연도 칸은 보는 달에 따라 연도가 바뀌지 않게 고정 이름, '직접 쓸게'는 고르는 말이라 제목 꼴로 */
function talkTitle(c: SajuTalkConcern): string {
  if (c === "free") return "직접 쓴 고민";
  return SAJU_CONCERN_CARD[c].label;
}

export function consultCardTitle(
  r: { consultationType?: string; emotionTag?: string | null; sajuProduct?: string | null },
  now: Date,
): string {
  const tag = r.emotionTag ?? null;
  const concern = concernFromTag(tag);
  if (concern) return talkTitle(concern);
  if (!tag) return FALLBACK;
  // 타로는 화면 이름(이름을 바꾼 고민·연도 고민). 옛 사주 상담은 저장된 말 그대로
  return r.consultationType === "tarot" ? emotionLabel(tag, now) : tag;
}

/** 사주톡 서브텍스트 — 고른 깊이 이름(예: "인연 오는 시기까지"). 사주톡이 아니면 null */
export function consultCardTalkSubtext(r: { emotionTag?: string | null; sajuProduct?: string | null }): string | null {
  const concern = concernFromTag(r.emotionTag ?? null);
  const depth = depthFromProduct(r.sajuProduct ?? null);
  return concern && depth ? depthLabel(concern, depth) : null;
}
