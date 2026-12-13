// 사주톡 [PILLAR:키] 마커 — 별콩이가 어떤 기둥 얘기를 하는 말풍선 앞에 쓰면, 화면이 그 기둥을 밝힌다.
// 목록 밖 키는 화면을 죽이지 않고 마커만 조용히 지운다([RECO] 와 같은 규율).
// 문단 분할은 lib/tarot/bubbles.ts parseIntoBubbles 와 같다(빈 줄 기준·마커 직후 버블에만 붙음).
import { END_MARKER_REGEX, TRAILING_PARTIAL_MARKER } from "@/lib/tarot/bubbles";
import { stripRecoMarkers } from "@/lib/reco-utils";
import type { PillarKey } from "./material";

export const PILLAR_MARKER_REGEX = /\[PILLAR:([a-z_]+)\]/g;

/** 스트림 도중 잘린 "[PILLAR:da" 같은 꼬리 */
const TRAILING_PARTIAL_PILLAR = /\[(?:P(?:I(?:L(?:L(?:A(?:R(?::[a-z_]*)?)?)?)?)?)?)?$/;

const PILLAR_KEYS: readonly PillarKey[] = [
  "year", "month", "day", "hour", "partner_day", "luck_year", "luck_daeun",
];

export interface PillarBubble {
  text: string;
  pillar: PillarKey | null;
}

export function stripPillarMarkers(s: string): string {
  return s.replace(PILLAR_MARKER_REGEX, "");
}

export function parsePillarBubbles(raw: string, allowed: readonly PillarKey[]): PillarBubble[] {
  const cleaned = stripRecoMarkers(
    raw
      .replace(TRAILING_PARTIAL_MARKER, "")
      .replace(TRAILING_PARTIAL_PILLAR, "")
      .replace(END_MARKER_REGEX, ""),
  );
  const bubbles: PillarBubble[] = [];
  let current: PillarKey | null = null;
  let nextIsFirst = false;
  for (const token of cleaned.split(/(\[PILLAR:[a-z_]+\])/g)) {
    const m = /^\[PILLAR:([a-z_]+)\]$/.exec(token);
    if (m) {
      const key = m[1] as string;
      const ok = (PILLAR_KEYS as readonly string[]).includes(key) && (allowed as readonly string[]).includes(key);
      current = ok ? (key as PillarKey) : null;
      nextIsFirst = ok;
      continue;
    }
    const paras = token.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    for (const p of paras) {
      bubbles.push({ text: p, pillar: nextIsFirst ? current : null });
      nextIsFirst = false;
    }
  }
  return bubbles;
}
