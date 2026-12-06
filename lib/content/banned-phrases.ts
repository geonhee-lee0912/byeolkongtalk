// 글·캡션·자막 공통 금지 표현 — 적중 보장·불안 자극·부적/굿 (설계 §2 실패 조건).
// scripts/content/reel/assemble.py 가 이 배열을 그대로 읽어 대조한다(테스트로 일치 확인).
export const BANNED_PHRASES: readonly string[] = [
  "100%",
  "정확히 맞",
  "반드시 이루어",
  "무조건 이루어",
  "부적",
  "굿을",
  "안 하면 큰일",
];

/** 걸린 금지 표현 목록(부분 문자열 비교). 빈 배열 = 통과 */
export function findBannedPhrases(text: string): string[] {
  return BANNED_PHRASES.filter((p) => text.includes(p));
}
