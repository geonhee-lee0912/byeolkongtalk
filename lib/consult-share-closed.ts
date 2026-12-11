// 상담 결과(타로·사주) 공유를 닫았다(운영자 12-11) — 남이 결과 주소를 열면 닫힘 화면을 띄운다.
// 비로그인(401)은 로그아웃한 본인일 수 있어(다른 브라우저·다시 볼 날 알림) 로그인하고 이 결과로 돌아오는 길을 준다. 로그인한 남(403)은 길 없음.

export type ClosedResultView = { loginHref: string | null };

/** 소유자 조회 응답 상태 → 닫힘 화면(닫힘이 아니면 null) */
export function closedResultView(status: number, resultPath: string): ClosedResultView | null {
  if (status === 401) return { loginHref: `/login?next=${encodeURIComponent(resultPath)}` };
  if (status === 403) return { loginHref: null };
  return null;
}
