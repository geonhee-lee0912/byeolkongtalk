// 앱 로그인 실패 기록 — 알림은 '로그인이 안 됐어' 한 줄뿐이라 사유가 어디에도 안 남는다. /api/log/error 로 보낼 본문을 만든다.
// 네이티브 SDK 문구엔 토큰이 없지만 길이는 자른다. 순수 모듈 — react-native import 금지(루트 CI 가 돌린다).

const MAX_REASON = 300;

export type LoginProvider = "kakao" | "apple";

export function loginFailureLog(provider: LoginProvider, platform: string, e: unknown) {
  const { code, status, message } = (e ?? {}) as { code?: unknown; status?: unknown; message?: unknown };
  const reason = typeof message === "string" && message ? message : String(e);
  return {
    level: "warn",
    message: `app_login_failed ${provider}: ${reason}`.slice(0, MAX_REASON),
    fingerprint: `app_login_failed_${provider}`,
    route: `app:login:${provider}`,
    context: {
      platform,
      code: typeof code === "string" ? code : null,
      status: typeof status === "number" ? status : null,
    },
  };
}

/** 실패 알림 문구. 애플 로그인 창이 '알 수 없는 오류'(ERR_REQUEST_UNKNOWN = ASAuthorizationError 1000)로 끝난 경우만 따로 —
 *  처음 애플로 가입하는 사람에게 애플 쪽에서 나는 오류로 보이고(우리 서버까지 오지 않는다) 다시 누르면 되는 경우가 많아,
 *  다시 누르기와 카카오를 안내한다. 그 밖(카카오·서버 단계 실패)은 예전 문구 그대로 */
export function loginFailureAlert(provider: LoginProvider, e: unknown): { title: string; body: string } {
  if (provider === "apple" && (e as { code?: unknown } | null)?.code === "ERR_REQUEST_UNKNOWN") {
    return { title: "애플 로그인이 잠깐 안 되고 있어", body: "한 번 더 눌러 보거나 카카오로 들어와줘" };
  }
  return { title: "로그인이 안 됐어", body: "잠시 후 다시 시도해줘" };
}
