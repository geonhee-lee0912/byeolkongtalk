// 사주톡 [PILLAR:키] 마커 — 별콩이가 어떤 기둥 얘기를 하는 말풍선 앞에 쓰면, 화면이 그 기둥을 밝힌다.
// 목록 밖 키는 화면을 죽이지 않고 마커만 조용히 지운다([RECO] 와 같은 규율).
// 문단 분할은 lib/tarot/bubbles.ts parseIntoBubbles 를 그대로 불러 쓴다(마커 직후 버블에만 pillar 가 붙음).
import { parseIntoBubbles } from "@/lib/tarot/bubbles";
import type { PillarKey } from "./material";

export const PILLAR_MARKER_REGEX = /\[PILLAR:([a-z_]+)\]/gi;

/** 스트림 도중 잘린 "[PILLAR:da" 같은 꼬리 */
const TRAILING_PARTIAL_PILLAR = /\[(?:P(?:I(?:L(?:L(?:A(?:R(?::[a-z_]*)?)?)?)?)?)?)?$/i;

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
  const cleaned = raw.replace(TRAILING_PARTIAL_PILLAR, "");
  const bubbles: PillarBubble[] = [];
  let current: PillarKey | null = null;
  let nextIsFirst = false;
  for (const token of cleaned.split(/(\[PILLAR:[a-z_]+\])/gi)) {
    const m = /^\[PILLAR:([a-z_]+)\]$/i.exec(token);
    if (m) {
      const key = m[1].toLowerCase();
      const ok = (PILLAR_KEYS as readonly string[]).includes(key) && (allowed as readonly string[]).includes(key);
      current = ok ? (key as PillarKey) : null;
      nextIsFirst = ok;
      continue;
    }
    // 문단 분할·END/RECO/부분 마커 정리는 타로 버블 파서에 맡긴다(규칙이 한 곳에 있다).
    for (const b of parseIntoBubbles(token)) {
      bubbles.push({ text: b.text, pillar: nextIsFirst ? current : null });
      nextIsFirst = false;
    }
  }
  return bubbles;
}
