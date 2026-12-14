// 현재 세션 + (로그인 시) 유저 프로필. AuthBootstrap 이 진입 시 호출.

import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase";
import { getSession } from "@/lib/session";
import { isAdminUserId } from "@/lib/admin";
import { getUserIdentities, primaryIdentity } from "@/lib/auth/user-identity";
import { httpsProfileImg } from "@/lib/auth/profile-img";
import type { AuthProvider } from "@/lib/auth/identity-hash";
import { completedSignupConsent, computeMissing, getConsentRecords } from "@/lib/consent/gate";
import { CONSENT_EFFECTIVE_AT, type ConsentItem } from "@/lib/consent/versions";
import { hasPaymentHistory } from "@/lib/consent/payments";
import { getAdConsent } from "@/lib/push/store";
import { logError } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET() {
  const { userId, anonymousId, isAuthenticated } = await getSession();

  if (!isAuthenticated || !userId) {
    return NextResponse.json({
      user: null,
      anonymousId,
      isAuthenticated: false,
      isAdmin: false,
    });
  }

  const supabase = getServiceSupabase();
  const { data: row } = await supabase
    .from("users")
    .select("id, nickname, profile_img, created_at")
    .eq("id", userId)
    .single();

  if (!row) {
    // 쿠키엔 user_id 있는데 DB 에 없는 케이스 (탈퇴 등) → 게스트로 강등
    return NextResponse.json({
      user: null,
      anonymousId,
      isAuthenticated: false,
      isAdmin: false,
    });
  }

  // 로그인 수단 — 표시용이라 조회가 실패해도 내 정보는 내려준다(기본 카카오)
  let provider: AuthProvider = "kakao";
  try {
    provider = primaryIdentity(await getUserIdentities(row.id))?.provider ?? "kakao";
  } catch {
    // 기본값 유지
  }

  // 동의 상태 — 조회가 실패해도 로그인은 막지 않는다(미동의 없음으로 내려준다)
  let consentRequired: ConsentItem[] = [];
  let consentContext = { isNewMember: false, hasPayments: false, adConsented: false, termsChanged: false };
  try {
    const records = await getConsentRecords(supabase, row.id);
    consentRequired = computeMissing(records, new Date());
    if (consentRequired.length > 0) {
      const hasPayments = await hasPaymentHistory(supabase, row.id);
      const ad = await getAdConsent(row.id, supabase);
      consentContext = {
        // 시행 뒤 가입 + 가입 동의를 마친 적 없음 — 약관 버전을 올린 회원이나, 동의한 뒤 마이에서 끈 회원에게
        // '가입 취소'(7일 뒤 자동 삭제)가 주 버튼이 되지 않게
        isNewMember:
          new Date(row.created_at as string).getTime() >= CONSENT_EFFECTIVE_AT.getTime() && !completedSignupConsent(records),
        hasPayments,
        adConsented: ad?.status === "granted",
        termsChanged: consentRequired.includes("terms"),
      };
    }
  } catch (err) {
    consentRequired = [];
    await logError(err, { route: "/api/auth/me", userId: row.id, extra: { step: "consent_lookup" } });
  }

  return NextResponse.json({
    user: {
      id: row.id,
      nickname: row.nickname,
      profile_img: httpsProfileImg(row.profile_img),
      provider,
    },
    anonymousId,
    isAuthenticated: true,
    isAdmin: isAdminUserId(row.id),
    consentRequired,
    consentContext,
  });
}
