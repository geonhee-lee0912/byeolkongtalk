// 동의 화면(components/consent/ConsentGate)을 둘러싼 클라 공용 규칙. 계약은 client.test.ts.
import type { ConsentItem } from "./versions";

/** AI·별 API 가 403 consent_required 를 돌려주면 이 window 이벤트로 동의 화면을 연다(AuthBootstrap 이 듣는다) */
export const CONSENT_REQUIRED_EVENT = "byeolkong:consent-required";

/** termsChanged — 지금 판 이용약관에 동의하지 않은 회원(동의 화면 위 '약관이 바뀌었어' 상자를 보인다).
 *  새 판에 동의하고 민감정보만 끈 회원은 false — 약관은 그대로라 바뀌었다고 하지 않는다 */
export type ConsentContext = { isNewMember: boolean; hasPayments: boolean; adConsented: boolean; termsChanged: boolean };

// 동의 화면을 띄우지 않는 화면(설계 §6-2) — 문서·탈퇴·로그아웃(/mypage 자체)·문의·운영자·로그인. 그 밖은 다 막는다.
// 마이의 다른 하위 화면(결제 내역 등)은 막는다 — 탈퇴·로그아웃은 /mypage 에 있다. /mypage/legal 은 앱에서 문서로 가는 유일한 길이라 연다.
// 알림 설정·알림의 수신거부 화면은 연다 — 광고 수신 동의 철회는 동의 화면에 막히면 안 된다(정보통신망법 제50조).
const EXEMPT_EXACT = ["/refund", "/mypage", "/mypage/legal", "/mypage/consent", "/mypage/notifications", "/push/unsubscribe", "/login"];
const EXEMPT_PREFIX = ["/terms", "/privacy", "/mypage/support", "/admin", "/api"];

export function isGateExemptPath(pathname: string): boolean {
  if (EXEMPT_EXACT.includes(pathname)) return true;
  return EXEMPT_PREFIX.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** 대화를 지운 상담을 열면 GET /api/readings/[id] 가 이 상태(본문 error "conversation_deleted")를 돌려준다 — 화면은 아래 문구만 */
export const CONVERSATION_DELETED_STATUS = 410;
export const CONVERSATION_DELETED_TEXT = "지운 대화야";

/** 거부 시트의 첫 버튼 — 결제한 적이 있으면 환불 요청, 결제 없는 신규 회원은 가입 취소, 결제 없는 기존 회원은 돌아가기 */
export function refusalPrimaryAction(ctx: { isNewMember: boolean; hasPayments: boolean }): "refund" | "cancel_signup" | "back" {
  if (ctx.hasPayments) return "refund";
  if (ctx.isNewMember) return "cancel_signup";
  return "back";
}

/** 1:1 문의 새 글 — 분류 '환불·결제'에 환불 요청 문장을 미리 채워 연다(받는 쪽은 app/mypage/support/new) */
export function supportPrefillUrl(): string {
  return `/mypage/support/new?category=refund&title=${encodeURIComponent("환불 요청")}&body=${encodeURIComponent("약관 동의 거부에 따른 남은 유료 별 환불 요청")}`;
}

export function isConsentRequiredBody(status: number, body: unknown): boolean {
  return status === 403 && !!body && typeof body === "object" && (body as { error?: unknown }).error === "consent_required";
}

function openConsentGate(body: unknown) {
  if (typeof window === "undefined") return;
  const missing = (body as { missing?: unknown }).missing;
  const detail = { missing: Array.isArray(missing) ? (missing as ConsentItem[]) : [] };
  window.dispatchEvent(new CustomEvent(CONSENT_REQUIRED_EVENT, { detail }));
}

/** 본문을 이미 읽은 호출부용(purchaseRequest 등). 동의가 필요하면 동의 화면을 열고 true */
export function handleConsentRequiredData(status: number, body: unknown): boolean {
  if (!isConsentRequiredBody(status, body)) return false;
  openConsentGate(body);
  return true;
}

/**
 * 응답 오류 처리 첫 줄에서 부른다. 403 consent_required 면 동의 화면을 열고 true — 호출부는 자기 오류 문구 없이 멈춘다.
 * 본문은 복제해 읽으므로 false 일 때 호출부가 그대로 다시 읽을 수 있다.
 */
export async function handleConsentRequired(res: Response): Promise<boolean> {
  if (res.status !== 403) return false;
  let body: unknown = null;
  try {
    body = await res.clone().json();
  } catch {
    return false;
  }
  return handleConsentRequiredData(res.status, body);
}

// 동의 상태 — AuthBootstrap 이 알리고, 자기 웰컴 팝업이 있는 /start 가 읽는다(동의를 마친 뒤에 팝업).
// unknown = 아직 /api/auth/me 를 못 봤다 · pending = 동의 화면을 띄워야 한다 · clear = 필요 없다(비로그인 포함)
export type ConsentStatus = "unknown" | "pending" | "clear";
let status: ConsentStatus = "unknown";
const listeners = new Set<() => void>();

export function getConsentStatus(): ConsentStatus {
  return status;
}

export function setConsentStatus(next: ConsentStatus): void {
  if (next === status) return;
  status = next;
  for (const l of listeners) l();
}

export function subscribeConsentStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
