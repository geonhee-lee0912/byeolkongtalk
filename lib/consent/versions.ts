// 동의 항목·버전·시행 시각. 광고 동의는 기존 ad_consents 로만 기록하고 여기에 넣지 않는다.
export type ConsentItem = "age14" | "terms" | "sensitive";

export const REQUIRED_ITEMS: readonly ConsentItem[] = ["age14", "terms", "sensitive"];

// 임시값 — Task 11 에서 약관 개정 날짜로 확정한다.
// 버전을 올리면 게이트(computeMissing)는 다시 동의를 받지만, 미동의 정리 크론(cleanup.ts)은 버전을 보지 않는다 —
// 옛 버전이라도 항목별 최신 기록이 granted 면 동의한 회원으로 보고 지우지 않는다.
export const CONSENT_VERSIONS: Record<ConsentItem, string> = {
  age14: "2026-12-11",
  terms: "2026-12-11",
  sensitive: "2026-12-11",
};

// 임시값 — 배포 때 실제 배포 시각으로 교체한다.
export const CONSENT_EFFECTIVE_AT = new Date("2026-12-11T00:00:00+09:00");

// 미동의 기존 회원 대화 일괄 삭제 시각 = 시행 + 3개월.
export const BULK_CLEANUP_AT: Date = (() => {
  const d = new Date(CONSENT_EFFECTIVE_AT);
  d.setMonth(d.getMonth() + 3);
  return d;
})();

// 동의 없이 나간 신규 회원 계정 삭제까지의 유예(가입 후 일수).
export const NEW_MEMBER_GRACE_DAYS = 7;
