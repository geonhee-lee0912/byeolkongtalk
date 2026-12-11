// 타로 상담 결과 공유 그림 주소 — 상담 결과 공유를 닫았다(운영자 12-11).
// 이미 나간 카카오톡 공유 미리보기가 이 주소를 부르므로 주소는 남기고, 리딩·대화를 읽지 않고 사이트 기본 그림(별콩톡 로고·문구)만 낸다.

import OpengraphImage from "@/app/opengraph-image";
import { checkRateLimit, getClientIp, maybeSweepExpired } from "@/lib/ratelimit";

export const runtime = "nodejs";

export async function GET(req: Request) {
  // Rate limit: ImageResponse CPU 보호 — IP당 분당 30건
  maybeSweepExpired();
  const rl = checkRateLimit({
    namespace: "og_tarot_ip",
    key: getClientIp(req),
    max: 30,
    windowMs: 60_000,
  });
  if (!rl.ok) {
    return new Response("rate_limited", {
      status: 429,
      headers: { "Retry-After": "60" },
    });
  }
  return OpengraphImage();
}
