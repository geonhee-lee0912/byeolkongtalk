// 동의 거부·일괄 정리 때 회원 대화 삭제 — messages 행 삭제 + readings.question 을 NULL 로.
// readings 행은 남긴다(어드민 지표가 readings 행 수를 센다).
import type { SupabaseClient } from "@supabase/supabase-js";

const PAGE = 1000; // Supabase Max rows 상한
const CHUNK = 100; // .in() 한 번에 넣을 id 수 — uuid 가 URL 에 들어간다(lib/push/store.ts 와 같은 이유)

async function readingIds(db: SupabaseClient, userId: string): Promise<string[]> {
  const ids: string[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("readings")
      .select("id")
      .eq("user_id", userId)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`readings 조회 실패: ${error.message}`);
    const rows = (data ?? []) as { id: string }[];
    ids.push(...rows.map((r) => r.id));
    if (rows.length < PAGE) return ids;
  }
}

/** refused = 매번 지운다(다시 동의했다 또 거부해도). bulk = 이미 정리한 회원이면 건너뛴다. 오류는 던진다. */
export async function deleteConversations(
  db: SupabaseClient,
  userId: string,
  kind: "refused" | "bulk",
): Promise<{ deleted: boolean }> {
  if (kind === "bulk") {
    const { data, error } = await db.from("consent_cleanups").select("user_id").eq("user_id", userId).maybeSingle();
    if (error) throw new Error(`consent_cleanups 조회 실패: ${error.message}`);
    if (data) return { deleted: false };
  }

  const ids = await readingIds(db, userId);
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { error } = await db.from("messages").delete().in("reading_id", ids.slice(i, i + CHUNK));
    if (error) throw new Error(`messages 삭제 실패: ${error.message}`);
  }
  const { error: qErr } = await db.from("readings").update({ question: null }).eq("user_id", userId);
  if (qErr) throw new Error(`readings.question 비우기 실패: ${qErr.message}`);

  const { error: cErr } = await db
    .from("consent_cleanups")
    .upsert({ user_id: userId, kind, done_at: new Date().toISOString() });
  if (cErr) throw new Error(`consent_cleanups 기록 실패: ${cErr.message}`);
  return { deleted: true };
}
