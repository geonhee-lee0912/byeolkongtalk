// 친구 초대 ReferralDb 의 Supabase 구현. 처리하는 중복(23505) 말고 오류는 던진다 — 호출부가 로그를 남긴다
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReferralDb, ReferralRow } from "./referral.ts";

const UNIQUE_VIOLATION = "23505";

export function supabaseReferralDb(supabase: SupabaseClient): ReferralDb {
  return {
    async findInviterByCode(code) {
      const { data, error } = await supabase.from("referral_codes").select("user_id").eq("code", code).maybeSingle();
      if (error) throw error;
      return (data?.user_id as string | undefined) ?? null;
    },

    async insertPending({ inviteeUserId, inviterUserId, code }) {
      const { error } = await supabase
        .from("referrals")
        .insert({ invitee_user_id: inviteeUserId, inviter_user_id: inviterUserId, code });
      if (error?.code === UNIQUE_VIOLATION) return "exists";
      if (error) throw error;
      return "inserted";
    },

    async findByInvitee(inviteeUserId) {
      const { data, error } = await supabase
        .from("referrals")
        .select("inviter_user_id, code, granted_at")
        .eq("invitee_user_id", inviteeUserId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const row: ReferralRow = {
        inviterUserId: data.inviter_user_id ?? null,
        code: data.code,
        grantedAt: data.granted_at ?? null,
      };
      return row;
    },

    async markGranted(inviteeUserId) {
      const { error } = await supabase
        .from("referrals")
        .update({ granted_at: new Date().toISOString() })
        .eq("invitee_user_id", inviteeUserId)
        .is("granted_at", null);
      if (error) throw error;
    },

    async getCode(userId) {
      const { data, error } = await supabase.from("referral_codes").select("code").eq("user_id", userId).maybeSingle();
      if (error) throw error;
      return (data?.code as string | undefined) ?? null;
    },

    async insertCode(userId, code) {
      // 23505 = 이미 내 코드가 있거나 코드가 겹침 — 어느 쪽인지는 호출부가 다시 읽어 가린다
      const { error } = await supabase.from("referral_codes").insert({ user_id: userId, code });
      if (error?.code === UNIQUE_VIOLATION) return "taken";
      if (error) throw error;
      return "inserted";
    },

    async inviterSummary(userId) {
      // 화면 표시용. Supabase Max rows 가 조용히 잘라서 1,000건을 넘는 회원은 starsEarned 가 모자랄 수 있다(invitedCount 는 count 라 정확)
      const { data, error, count } = await supabase
        .from("star_transactions")
        .select("amount", { count: "exact" })
        .eq("user_id", userId)
        .eq("source", "referral_inviter")
        .limit(1000);
      if (error) throw error;
      const starsEarned = (data ?? []).reduce((sum, r) => sum + (r.amount as number), 0);
      return { invitedCount: count ?? 0, starsEarned };
    },
  };
}
