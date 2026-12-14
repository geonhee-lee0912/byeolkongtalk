// CSRF: Origin/Referer 가 우리 도메인인지 확인 (app/api/auth/withdraw/route.ts 와 같은 규칙)
export function isSameOriginRequest(request: Request): boolean {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
  const allowedOrigin = new URL(baseUrl).origin;
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  return origin === allowedOrigin || (referer ? referer.startsWith(allowedOrigin) : false);
}
