// 결제 이력 = payments 행 중 completed·refunded. pending(결제하다 만 것)은 이력이 아니다. DB 오류는 던진다.
import type { SupabaseClient } from "@supabase/supabase-js";

export async function hasPaymentHistory(db: SupabaseClient, userId: string): Promise<boolean> {
  const { count, error } = await db
    .from("payments")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .in("status", ["completed", "refunded"]);
  if (error) throw new Error(`payments 조회 실패: ${error.message}`);
  return (count ?? 0) > 0;
}
