// 친구 초대 ReferralDb 의 Supabase 구현. 처리하는 중복(23505) 말고 오류는 던진다 — 호출부가 로그를 남긴다.
// 원문 오류 대신 dbFailure(코드·상태만) — details 에 회원 번호가 실리고 error_logs 는 탈퇴 뒤에도 남는다
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReferralDb, ReferralRow } from "./referral.ts";
import { dbFailure } from "../auth/db-failure.ts";

const UNIQUE_VIOLATION = "23505";
const SUMMARY_PAGE = 1000; // 한 번에 달라는 행 수 — 서버 상한이 더 작아도 받은 만큼 넘기니 합은 맞다

export function supabaseReferralDb(supabase: SupabaseClient): ReferralDb {
  return {
    async findInviterByCode(code) {
      const { data, error, status } = await supabase
        .from("referral_codes")
        .select("user_id")
        .eq("code", code)
        .maybeSingle();
      if (error) throw dbFailure("referral code lookup", error, status);
      return (data?.user_id as string | undefined) ?? null;
    },

    async insertPending({ inviteeUserId, inviterUserId, code }) {
      const { error, status } = await supabase
        .from("referrals")
        .insert({ invitee_user_id: inviteeUserId, inviter_user_id: inviterUserId, code });
      if (error?.code === UNIQUE_VIOLATION) return "exists";
      if (error) throw dbFailure("referral insert", error, status);
      return "inserted";
    },

    async findByInvitee(inviteeUserId) {
      const { data, error, status } = await supabase
        .from("referrals")
        .select("id, inviter_user_id, code, granted_at")
        .eq("invitee_user_id", inviteeUserId)
        .maybeSingle();
      if (error) throw dbFailure("referral lookup", error, status);
      if (!data) return null;
      const row: ReferralRow = {
        id: data.id,
        inviterUserId: data.inviter_user_id ?? null,
        code: data.code,
        grantedAt: data.granted_at ?? null,
      };
      return row;
    },

    async markGranted(inviteeUserId) {
      const { error, status } = await supabase
        .from("referrals")
        .update({ granted_at: new Date().toISOString() })
        .eq("invitee_user_id", inviteeUserId)
        .is("granted_at", null);
      if (error) throw dbFailure("referral grant mark", error, status);
    },

    async getCode(userId) {
      const { data, error, status } = await supabase
        .from("referral_codes")
        .select("code")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw dbFailure("referral code read", error, status);
      return (data?.code as string | undefined) ?? null;
    },

    async insertCode(userId, code) {
      // 23505 = 이미 내 코드가 있거나 코드가 겹침 — 어느 쪽인지는 호출부가 다시 읽어 가린다
      const { error, status } = await supabase.from("referral_codes").insert({ user_id: userId, code });
      if (error?.code === UNIQUE_VIOLATION) return "taken";
      if (error) throw dbFailure("referral code insert", error, status);
      return "inserted";
    },

    async inviterSummary(userId) {
      // 화면 표시용. Supabase Max rows 가 한 번에 받는 행을 조용히 자르므로(AGENTS.md) 받은 만큼 넘기며 빈 쪽이 나올 때까지 더한다.
      // 쪽마다 같은 순서가 되도록 id(기본 키)로 정렬한다 — 순서가 없으면 쪽 사이에 행이 겹치거나 빠진다.
      let invitedCount = 0;
      let starsEarned = 0;
      for (;;) {
        const { data, error, status } = await supabase
          .from("star_transactions")
          .select("amount")
          .eq("user_id", userId)
          .eq("source", "referral_inviter")
          .order("id")
          .range(invitedCount, invitedCount + SUMMARY_PAGE - 1);
        if (error) throw dbFailure("referral summary", error, status);
        const rows = data ?? [];
        if (rows.length === 0) break;
        invitedCount += rows.length;
        for (const r of rows) starsEarned += r.amount as number;
      }
      return { invitedCount, starsEarned };
    },
  };
}
