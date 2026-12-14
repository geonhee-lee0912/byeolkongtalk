// 라우트 테스트 전용 — @/lib/consent/require 자리에 끼워 동의 조회 없이 통과시킨다(이 테스트들의 관심사는 동의가 아니다).
// 동의 게이트 자체는 require.test.ts 와 gated-routes.test.ts 가 본다.
export async function requireConsent(_userId: string | null): Promise<null> {
  return null;
}
