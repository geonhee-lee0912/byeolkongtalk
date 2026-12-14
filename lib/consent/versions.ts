// 동의 항목·버전·시행 시각. 광고 동의는 기존 ad_consents 로만 기록하고 여기에 넣지 않는다.
export type ConsentItem = "age14" | "terms" | "sensitive";

export const REQUIRED_ITEMS: readonly ConsentItem[] = ["age14", "terms", "sensitive"];

// 시행일(2026-12-14 운영 배포).
// 버전을 올리면 게이트(computeMissing)는 다시 동의를 받지만, 미동의 정리 크론(cleanup.ts)은 버전을 보지 않는다 —
// 옛 버전이라도 항목별 최신 기록이 granted 면 동의한 회원으로 보고 지우지 않는다.
export const CONSENT_VERSIONS: Record<ConsentItem, string> = {
  age14: "2026-12-14",
  terms: "2026-12-14",
  sensitive: "2026-12-14",
};

// 시행 시각 = 시행일 오전 10시(KST) — 운영 배포(09:52) 직후. 그 전 옛 화면으로 가입한 회원은 기존 회원으로 본다(운영자 12-14).
export const CONSENT_EFFECTIVE_AT = new Date("2026-12-14T10:00:00+09:00");

// 미동의 기존 회원 대화 일괄 삭제 시각 = 시행 + 3개월.
export const BULK_CLEANUP_AT: Date = (() => {
  const d = new Date(CONSENT_EFFECTIVE_AT);
  d.setMonth(d.getMonth() + 3);
  return d;
})();

// 동의 없이 나간 신규 회원 계정 삭제까지의 유예(가입 후 일수).
export const NEW_MEMBER_GRACE_DAYS = 7;
