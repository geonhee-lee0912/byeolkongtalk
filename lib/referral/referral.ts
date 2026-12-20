// 친구 초대 판단 로직 — DB 와 별 지급을 주입받는 순수 함수(Supabase·Next·lib/stars 를 import 하지 않는다)
import { generateReferralCode, isValidReferralCode } from "./code.ts";
import { REFERRAL_INVITEE_STARS, REFERRAL_INVITER_STARS } from "../constants.ts";

export interface ReferralRow {
  /** 초대 기록 referrals.id */
  id: string;
  inviterUserId: string | null;
  code: string;
  grantedAt: string | null;
}

export interface ReferralDb {
  findInviterByCode(code: string): Promise<string | null>;
  insertPending(r: { inviteeUserId: string; inviterUserId: string; code: string }): Promise<"inserted" | "exists">;
  findByInvitee(inviteeUserId: string): Promise<ReferralRow | null>;
  /** granted_at 이 NULL 일 때만 now() */
  markGranted(inviteeUserId: string): Promise<void>;
  getCode(userId: string): Promise<string | null>;
  insertCode(userId: string, code: string): Promise<"inserted" | "taken">;
  inviterSummary(userId: string): Promise<{ invitedCount: number; starsEarned: number }>;
}

/** `chargeStars` 와 같은 모양(필요한 부분만). 같은 paymentId 는 DB 가 한 번만 반영한다 */
export type ChargeFn = (
  userId: string,
  amount: number,
  paymentId: string,
  source: string,
) => Promise<{ success: boolean }>;

/** 웹 가입 직후 초대 쿠키로 '대기' 한 줄을 적는다. 아무것도 던지지 않는 건 호출부 몫 */
export async function recordReferralOnSignUp(a: {
  enabled: boolean;
  welcomeClaimed: boolean;
  cookieValue: string | undefined;
  inviteeUserId: string;
  db: ReferralDb;
}): Promise<"skipped" | "invalid_code" | "no_inviter" | "self" | "recorded" | "exists"> {
  if (!a.enabled || !a.welcomeClaimed) return "skipped";
  const code = a.cookieValue;
  if (!isValidReferralCode(code)) return "invalid_code";
  const inviterUserId = await a.db.findInviterByCode(code);
  if (!inviterUserId) return "no_inviter";
  if (inviterUserId === a.inviteeUserId) return "self";
  const r = await a.db.insertPending({ inviteeUserId: a.inviteeUserId, inviterUserId, code });
  return r === "inserted" ? "recorded" : "exists";
}

/** 동의 완료 뒤 대기를 찾아 양쪽에 준다. 실패하면 throw — granted 로 적지 않아 다시 불러도 같은 paymentId 라 중복 지급 없음 */
export async function grantPendingReferral(
  db: ReferralDb,
  charge: ChargeFn,
  inviteeUserId: string,
): Promise<"none" | "already" | "granted"> {
  const row = await db.findByInvitee(inviteeUserId);
  if (!row) return "none";
  if (row.grantedAt) return "already";

  // 초대한 사람 키는 초대 기록 id — 친구가 탈퇴해도 초대한 사람 별 기록에 친구 회원 id 가 남지 않게.
  const inviteePay = `referral_invitee:${inviteeUserId}`;
  const r1 = await charge(inviteeUserId, REFERRAL_INVITEE_STARS, inviteePay, "referral_invitee");
  if (!r1.success) throw new Error(`referral charge failed: invitee`);

  // 초대한 사람이 탈퇴해 NULL 이면 친구 몫만
  if (row.inviterUserId) {
    const inviterPay = `referral_inviter:${row.id}`;
    const r2 = await charge(row.inviterUserId, REFERRAL_INVITER_STARS, inviterPay, "referral_inviter");
    if (!r2.success) throw new Error(`referral charge failed: inviter`);
  }

  await db.markGranted(inviteeUserId);
  return "granted";
}

/** 내 초대 코드 — 있으면 그대로, 없으면 만든다(겹치거나 동시 생성이면 다시 읽고 재시도) */
export async function getOrCreateReferralCode(
  db: ReferralDb,
  userId: string,
  gen: () => string = generateReferralCode,
): Promise<string> {
  const existing = await db.getCode(userId);
  if (existing) return existing;
  for (let i = 0; i < 5; i++) {
    const code = gen();
    if ((await db.insertCode(userId, code)) === "inserted") return code;
    const now = await db.getCode(userId);
    if (now) return now;
  }
  throw new Error("referral code generation failed");
}

export type InviteView = {
  codeValid: boolean;
  viewer: "guest" | "member" | "self"; // self = 내 초대 링크를 내가 연 경우
  invited: "none" | "pending" | "granted";
};

/** 초대 쿠키에 남길 코드 — 유효한 코드로 들어온 비회원일 때만(서버가 쓴다). 아니면 null */
export function referralCookieValue(view: InviteView, code: string): string | null {
  return view.codeValid && view.viewer === "guest" && isValidReferralCode(code) ? code : null;
}

/** 초대 페이지가 보여줄 상태 */
export async function inviteView(
  db: ReferralDb,
  code: string,
  viewerUserId: string | null,
): Promise<InviteView> {
  const inviterId = isValidReferralCode(code) ? await db.findInviterByCode(code) : null;
  const codeValid = inviterId !== null;
  if (!viewerUserId) return { codeValid, viewer: "guest", invited: "none" };
  if (inviterId !== null && inviterId === viewerUserId) return { codeValid: true, viewer: "self", invited: "none" };
  const row = await db.findByInvitee(viewerUserId);
  const invited = !row ? "none" : row.grantedAt ? "granted" : "pending";
  return { codeValid, viewer: "member", invited };
}

/** 초대 페이지 상태 + 동의 직후 새로고침이면 못 받은 지급을 다시 시도(실패 재시도는 여기뿐) */
export async function inviteViewAfterConsent(
  db: ReferralDb,
  charge: ChargeFn,
  code: string,
  viewerUserId: string | null,
  consentComplete: (userId: string) => Promise<boolean>,
  onGrantError: (err: unknown) => Promise<void> | void,
): Promise<InviteView> {
  const view = await inviteView(db, code, viewerUserId);
  if (view.viewer !== "member" || view.invited !== "pending" || !viewerUserId) return view;
  if (!(await consentComplete(viewerUserId))) return view;
  try {
    await grantPendingReferral(db, charge, viewerUserId);
    return { ...view, invited: "granted" };
  } catch (err) {
    await onGrantError(err);
    return view;
  }
}
