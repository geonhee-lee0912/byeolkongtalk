// Meta Conversions API — 서버 발화 전환 이벤트 (iOS/쿠키 차단 대응).
// Pixel(클라)은 PageView만, 전환(가입/생일 첫 입력/체험완료/충전 시트/구매)은 여기서만 보내 중복을 원천 차단.
import { waitUntil } from "@vercel/functions";
import { logError } from "./logger";
import { getServiceSupabase } from "./supabase";
import { fbcFromAcquisition } from "./acquisition";
import { parseAppUserAgent } from "./app-bridge/protocol";

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID;
const ACCESS_TOKEN = process.env.META_CAPI_ACCESS_TOKEN;

type CapiEventName =
  | "CompleteRegistration" // 카카오 가입
  | "StartTrial" // 무료 리딩(체험) 완료
  | "Lead" // 내 사주에 생년월일 첫 저장 (lib/birth-lead.ts)
  | "AddToCart" // 잔액 부족 확인 모달 노출(paywall_shown, 2026-10-04~) 또는 그 자리 충전 시트 열림 (타로 광고 최적화, lib/analytics/recharge-source.ts)
  | "Purchase"; // 별 충전 결제

type CapiEventParams = {
  eventName: CapiEventName;
  userId: string; // 요청 식별용(fbc 조회·로그). Meta 로는 보내지 않는다(external_id 금지)
  eventId: string; // 멱등/중복제거 키 (예: reg:{userId}, purchase:{paymentId})
  value?: number; // Purchase 원화 금액
  fbp?: string | null; // _fbp 쿠키
  fbc?: string | null; // _fbc 쿠키
  clientIp?: string | null;
  userAgent?: string | null;
  sourceUrl?: string;
  /** 앱(웹뷰·앱 서버 호출)에서 온 요청 — 보내지 않는다(capiSignalsFromRequest 가 채운다) */
  fromApp?: boolean;
};

// fire-and-forget 호출용 — waitUntil 로 응답 반환 후에도 전송 완료까지 인스턴스 유지.
// (void sendCapiEvent(...) 만 하면 Vercel 이 함수를 얼리면서 소켓이 끊겨
//  TypeError: fetch failed + 전환 이벤트 유실이 발생)
export function sendCapiEvent(params: CapiEventParams): void {
  if (!PIXEL_ID || !ACCESS_TOKEN) return; // 미설정 시 no-op (dev 안전)
  // 앱 안에서는 광고 측정 이벤트를 보내지 않는다 — 애플 기준 ATT 없는 '추적'(5.1.2). 웹 브라우저만 보낸다(운영자 결정 2026-11-23)
  if (params.fromApp) return;
  waitUntil(deliverCapiEvent(params));
}

// 요청에 _fbc 쿠키가 없을 때의 대체 — 유입 기록(user_acquisition)의 fbclid 로 만든다(lib/acquisition.ts).
// 랜딩 때 _fbc 를 잡은 유입은 2,378건 중 23건뿐이었다(2026-10-04 prod, 이벤트 매칭 품질 6.1/10).
// 조회가 실패해도 이벤트는 fbc 없이 보낸다(전환 유실 > fbc 유실).
async function storedFbc(userId: string): Promise<string | null> {
  try {
    const { data, error } = await getServiceSupabase()
      .from("user_acquisition")
      .select("fbc, fbclid, first_seen_at, created_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return data ? fbcFromAcquisition(data, new Date()) : null;
  } catch (e) {
    await logError(e, { route: "lib/meta-capi", userId, extra: { step: "fbc_lookup" } });
    return null;
  }
}

// 제외 표(meta_capi_optouts)에 있는 회원은 보내지 않는다(개인정보처리방침: 요청 시 서버 전송 중단).
// 조회가 실패하면 보내지 않는다 — 제외 요청을 못 지키는 쪽이 전환 유실보다 크다(fail closed).
async function isCapiOptedOut(userId: string): Promise<boolean> {
  const { data, error } = await getServiceSupabase()
    .from("meta_capi_optouts")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return !!data;
}

// 테스트용 주입 지점
type CapiDeps = { isOptedOut: typeof isCapiOptedOut; logError: typeof logError };
let deps: CapiDeps = { isOptedOut: isCapiOptedOut, logError };
export function __setCapiDepsForTest(d: Partial<CapiDeps> | null): void {
  deps = { isOptedOut: isCapiOptedOut, logError, ...(d ?? {}) };
}

/** Meta user_data — 회원 번호 해시(external_id)는 넣지 않는다 */
export function buildCapiUserData(p: {
  fbp?: string | null;
  fbc?: string | null;
  clientIp?: string;
  userAgent?: string;
}): Record<string, string> {
  return {
    ...(p.fbp ? { fbp: p.fbp } : {}),
    ...(p.fbc ? { fbc: p.fbc } : {}),
    ...(p.clientIp ? { client_ip_address: p.clientIp } : {}),
    ...(p.userAgent ? { client_user_agent: p.userAgent } : {}),
  };
}

async function deliverCapiEvent(params: CapiEventParams): Promise<void> {
  try {
    try {
      if (await deps.isOptedOut(params.userId)) return;
    } catch (e) {
      await deps.logError(e, { route: "lib/meta-capi", userId: params.userId, extra: { step: "optout_lookup" } });
      return;
    }
    const fbc = params.fbc ?? (await storedFbc(params.userId));
    const body = {
      data: [
        {
          event_name: params.eventName,
          event_time: Math.floor(Date.now() / 1000),
          event_id: params.eventId,
          action_source: "website",
          event_source_url: params.sourceUrl ?? "https://byeolkongtalk.com",
          user_data: buildCapiUserData({
            fbp: params.fbp,
            fbc,
            clientIp: params.clientIp ?? undefined,
            userAgent: params.userAgent ?? undefined,
          }),
          ...(params.eventName === "Purchase"
            ? { custom_data: { currency: "KRW", value: params.value ?? 0 } }
            : {}),
        },
      ],
    };
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${PIXEL_ID}/events?access_token=${ACCESS_TOKEN}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        // Meta 응답 지연 시 waitUntil 이 인스턴스를 오래 붙잡지 않도록 상한
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) {
      const text = await res.text();
      await logError(new Error(`CAPI ${params.eventName} failed: ${text}`), {
        route: "lib/meta-capi",
        userId: params.userId,
        extra: { eventName: params.eventName, eventId: params.eventId },
      });
    }
  } catch (e) {
    await logError(e, {
      route: "lib/meta-capi",
      userId: params.userId,
      extra: { eventName: params.eventName, eventId: params.eventId },
    });
  }
}

/** 앱에서 온 요청인지 — 웹뷰(UA 꼬리 ByeolkongApp) · 앱 로그인 라우트(/api/auth/app/ — 앱의 네이티브 요청엔 UA 꼬리가 없다) ·
 *  앱 토큰(Authorization Bearer — 앱만 쓴다, lib/auth/session-resolve.ts) */
function isAppRequest(request: Request): boolean {
  if (parseAppUserAgent(request.headers.get("user-agent"))) return true;
  if (/^bearer\s/i.test(request.headers.get("authorization") ?? "")) return true;
  try {
    return new URL(request.url).pathname.startsWith("/api/auth/app/");
  } catch {
    return false;
  }
}

/** 요청에서 CAPI 매칭용 신호 추출 (fbp/fbc 쿠키 + IP + UA) + 앱 요청 표시(앱이면 sendCapiEvent 가 보내지 않는다) */
export function capiSignalsFromRequest(request: Request): {
  fbp: string | null;
  fbc: string | null;
  clientIp: string | null;
  userAgent: string | null;
  fromApp: boolean;
} {
  const cookie = request.headers.get("cookie") ?? "";
  const pick = (name: string) =>
    cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`))?.[1] ?? null;
  return {
    fbp: pick("_fbp"),
    fbc: pick("_fbc"),
    clientIp:
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: request.headers.get("user-agent"),
    fromApp: isAppRequest(request),
  };
}
