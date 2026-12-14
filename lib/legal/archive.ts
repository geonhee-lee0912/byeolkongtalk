// 약관·개인정보처리방침 판 등록표 — 개정판마다 그 판 그대로를 영구 주소(/terms/history/<시행일>)로 남긴다(이번 판부터, 지난 판은 소급 안 함).
// 규칙(archive.test.ts 가 지킨다):
//  - 문서마다 body 가 "live" 인 판은 정확히 하나이고 맨 끝(가장 최근)이다. "live" = 지금의 components/legal/<Terms|Privacy>Body.tsx.
//  - 개정할 때: ① 지금 Body 파일을 components/legal/archive/<terms|privacy>-<YYYY-MM-DD>.tsx 로 그대로 복사해 얼린 뒤
//      그 판의 body 를 그 컴포넌트로 바꾸고 ② 새 판 줄을 "live" 로 더한다.
//  - 배포 때 Body 파일의 SHIM_DATE(시행일)를 실제 날짜로 바꾸면 live 판의 effective 도 같이 바꾼다.
import type { ComponentType } from "react";

export type LegalDoc = "terms" | "privacy";
export type LegalVersion = { effective: string; body: "live" | ComponentType };

export const LEGAL_ARCHIVE: Record<LegalDoc, LegalVersion[]> = {
  // effective 는 시행일(lib/consent/versions.ts CONSENT_VERSIONS.terms·SHIM_DATE 와 같다 — effective-date.test.ts 가 잠근다)
  terms: [{ effective: "2026-12-14", body: "live" }],
  privacy: [{ effective: "2026-12-14", body: "live" }],
};

export function findLegalVersion(doc: LegalDoc, date: string): LegalVersion | undefined {
  return LEGAL_ARCHIVE[doc].find((v) => v.effective === date);
}

/** 최근 순 */
export function legalVersionsNewestFirst(doc: LegalDoc): LegalVersion[] {
  return [...LEGAL_ARCHIVE[doc]].reverse();
}
