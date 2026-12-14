// 동의 거부·일괄 정리 때 회원 상담 대화 삭제 — 상담 readings 의 messages 행 삭제 + 그 readings.question 을 NULL 로
// + 우리 사이 관계 파일의 대화 요약과 메모 속 대화 글 비우기 + 위기 기록(sensitive_alerts, 대화 발췌) 삭제. readings 행은 남긴다(어드민 지표가 readings 행 수를 센다).
// 산 운세 리포트(emotion_tag 가 fortune: 로 시작 — 리포트가 assistant 메시지 1건으로 저장된다)는 상담 대화가 아니라 남긴다.
// 우리 사이 스레드·연습(relationship / relationship_sim)도 readings + messages 라 같이 지워진다.
import type { SupabaseClient } from "@supabase/supabase-js";
import { FORTUNE_SENTINEL_PREFIX } from "@/lib/fortune/types";
import { getConsentRecords, sensitiveRefusedAt } from "./gate";

const PAGE = 1000; // Supabase Max rows 상한
const CHUNK = 100; // .in() 한 번에 넣을 id 수 — uuid 가 URL 에 들어간다(lib/push/store.ts 와 같은 이유)

/** 관계 메모 중 대화에서 나온 글(lib/relationship/types.ts RelationshipMemo) — 대화와 같이 지운다 */
const CONVERSATION_MEMO_KEYS = ["prescriptions", "pending_checkin", "skill_log"] as const;

/** 운세 리포트가 아닌 readings — 지울 상담 대화 */
export function isConsultationReading(r: { emotion_tag: string | null }): boolean {
  return !r.emotion_tag?.startsWith(FORTUNE_SENTINEL_PREFIX);
}

async function consultationReadingIds(db: SupabaseClient, userId: string): Promise<string[]> {
  const ids: string[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("readings")
      .select("id, emotion_tag")
      .eq("user_id", userId)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`readings 조회 실패: ${error.message}`);
    const rows = (data ?? []) as { id: string; emotion_tag: string | null }[];
    ids.push(...rows.filter(isConsultationReading).map((r) => r.id));
    if (rows.length < PAGE) return ids;
  }
}

/** 이 회원 위기 알림(sensitive_alerts)의 어드민 검토 메모 사본(admin_actions.payload.note)을 비운다. 알림이 없으면 admin_actions 를 건드리지 않는다. 오류는 던진다 */
async function clearReviewNoteCopies(db: SupabaseClient, userId: string): Promise<void> {
  const alertIds: string[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("sensitive_alerts")
      .select("id")
      .eq("user_id", userId)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`sensitive_alerts 조회 실패: ${error.message}`);
    const rows = (data ?? []) as { id: string | number }[];
    alertIds.push(...rows.map((r) => String(r.id)));
    if (rows.length < PAGE) break;
  }
  for (let i = 0; i < alertIds.length; i += CHUNK) {
    const { data, error } = await db
      .from("admin_actions")
      .select("id, payload")
      .eq("action", "sensitive_review")
      .in("target_id", alertIds.slice(i, i + CHUNK));
    if (error) throw new Error(`admin_actions 조회 실패: ${error.message}`);
    for (const row of (data ?? []) as { id: string | number; payload: Record<string, unknown> | null }[]) {
      if (!row.payload || !("note" in row.payload)) continue;
      const { note: _note, ...rest } = row.payload;
      const { error: uErr } = await db.from("admin_actions").update({ payload: rest }).eq("id", row.id);
      if (uErr) throw new Error(`admin_actions 메모 비우기 실패: ${uErr.message}`);
    }
  }
}

/** 마지막으로 대화를 지운 시각(consent_cleanups.done_at) — 없으면 null. 오류는 던진다 */
export async function conversationsClearedAt(db: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await db.from("consent_cleanups").select("done_at").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`consent_cleanups 조회 실패: ${error.message}`);
  return (data as { done_at: string } | null)?.done_at ?? null;
}

/** 대화를 지운 상담 — 마지막 정리 전에 만든 상담 readings(정리는 그때 있던 상담을 다 지운다). 운세 리포트는 지우지 않는다 */
export function isConversationDeleted(
  r: { emotion_tag: string | null; created_at: string },
  clearedAt: string | null,
): boolean {
  return clearedAt !== null && isConsultationReading(r) && Date.parse(r.created_at) <= Date.parse(clearedAt);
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

  const ids = await consultationReadingIds(db, userId);
  for (let i = 0; i < ids.length; i += CHUNK) {
    const chunk = ids.slice(i, i + CHUNK);
    const { error } = await db.from("messages").delete().in("reading_id", chunk);
    if (error) throw new Error(`messages 삭제 실패: ${error.message}`);
    // 원래 질문과, 대화에서 뽑아 둔 다음 추천(next_reco 의 질문·훅)도 비운다 — 둘 다 대화에서 나온 고민 내용이다
    const { error: qErr } = await db.from("readings").update({ question: null, next_reco: null }).in("id", chunk);
    if (qErr) throw new Error(`readings.question·next_reco 비우기 실패: ${qErr.message}`);
  }

  // 우리 사이 대화에서 뽑은 요약·처방·체크인·스킬 요약 — 대화를 지우면 같이 비운다.
  // 메모의 나머지(산 남은 턴 skill_grace, 글 없는 진행 중 스킬 상태 active_skill)는 둔다
  const { data: rels, error: relErr } = await db.from("relationships").select("id, memo").eq("user_id", userId);
  if (relErr) throw new Error(`relationships 조회 실패: ${relErr.message}`);
  for (const rel of (rels ?? []) as { id: string; memo: Record<string, unknown> | null }[]) {
    const memo = { ...(rel.memo ?? {}) };
    for (const key of CONVERSATION_MEMO_KEYS) delete memo[key];
    const { error: rErr } = await db
      .from("relationships")
      .update({ rolling_summary: null, summarized_msg_count: 0, memo })
      .eq("id", rel.id);
    if (rErr) throw new Error(`relationships 요약 비우기 실패: ${rErr.message}`);
  }

  // 어드민 검토 메모는 admin_actions(sensitive_review, target_id = 알림 id)에도 복사돼 있다 — 알림을 지우기 전에 그 사본의 note 를 비운다
  await clearReviewNoteCopies(db, userId);

  // 위기 기록(sensitive_alerts)은 전부 상담 대화의 발췌(message_text)다 — 운세 리포트는 기록을 만들지 않는다. 대화와 같이 지운다
  const { error: aErr } = await db.from("sensitive_alerts").delete().eq("user_id", userId);
  if (aErr) throw new Error(`sensitive_alerts 삭제 실패: ${aErr.message}`);

  const { error: cErr } = await db
    .from("consent_cleanups")
    .upsert({ user_id: userId, kind, done_at: new Date().toISOString() });
  if (cErr) throw new Error(`consent_cleanups 기록 실패: ${cErr.message}`);
  return { deleted: true };
}

/** 상담 한 턴을 다 저장한 뒤 부른다 — 이 턴이 도는 사이(다른 탭·마이) 회원이 민감정보 동의를 껐으면 방금 저장한 것까지 다시 지운다.
 *  철회는 거부 기록을 먼저 남기고 대화를 지운다. 그래서 저장(대화·위기 기록)을 다 끝낸 뒤 확인하면 어떤 순서로 엇갈려도 남지 않는다:
 *  확인이 거부 기록보다 늦으면 여기서 지우고, 이르면 저장이 철회의 삭제보다 앞이라 철회가 지운다.
 *  지웠으면 true. 오류는 던진다 — 답은 이미 나갔으니 호출자가 기록만 한다. 남은 대화는 정리 크론 (c)가
 *  '끈 회원에게 남은 대화'(conversationRemains)로 찾아 다시 지운다 */
export async function purgeIfRefusedAfterSave(db: SupabaseClient, userId: string): Promise<boolean> {
  if (sensitiveRefusedAt(await getConsentRecords(db, userId)) === null) return false;
  await deleteConversations(db, userId, "refused");
  return true;
}

/** 지울 상담 대화(운세 리포트 아닌 readings 의 messages·question·next_reco)나 위기 기록이 하나라도 남아 있나.
 *  동의를 끈 회원은 상담을 못 하니(requireConsent) 남은 것은 전부 지웠어야 할 것이다 — 정리 크론 (c)가 쓴다.
 *  question 도 본다: 상담을 여는 라우트(타로 시작·이어 보기)는 동의 확인 직후 철회가 끼면 대화 없이 고민 글만 남긴다.
 *  시각으로 거르지 않는다: 삭제 도중(메시지 삭제 뒤·정리 기록 전) 저장된 것은 정리 시각보다 앞선다. 오류는 던진다 */
export async function conversationRemains(db: SupabaseClient, userId: string): Promise<boolean> {
  const { data: alerts, error: aErr } = await db.from("sensitive_alerts").select("id").eq("user_id", userId).range(0, 0);
  if (aErr) throw new Error(`sensitive_alerts 조회 실패: ${aErr.message}`);
  if ((alerts ?? []).length > 0) return true;
  const ids: string[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("readings")
      .select("id, emotion_tag, question, next_reco")
      .eq("user_id", userId)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`readings 조회 실패: ${error.message}`);
    const rows = (data ?? []) as { id: string; emotion_tag: string | null; question: string | null; next_reco: unknown }[];
    for (const r of rows.filter(isConsultationReading)) {
      if (r.question != null || r.next_reco != null) return true;
      ids.push(r.id);
    }
    if (rows.length < PAGE) break;
  }
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await db
      .from("messages")
      .select("id")
      .in("reading_id", ids.slice(i, i + CHUNK))
      .range(0, 0);
    if (error) throw new Error(`messages 조회 실패: ${error.message}`);
    if ((data ?? []).length > 0) return true;
  }
  return false;
}

/** 동의를 끈 상태인데 철회 삭제가 끝나지 않았나 — 거부 뒤로 정리 기록이 없거나, 지울 상담 대화·위기 기록이 남았다.
 *  다시 동의하기 전에 확인한다(app/api/consent): 다시 동의하면 정리 크론 (c)가 이 회원을 건너뛰기 때문이다. 오류는 던진다 */
export async function refusalDeletePending(db: SupabaseClient, userId: string): Promise<boolean> {
  const refusedAt = sensitiveRefusedAt(await getConsentRecords(db, userId));
  if (refusedAt === null) return false;
  const done = await conversationsClearedAt(db, userId);
  if (done === null || Date.parse(done) < Date.parse(refusedAt)) return true;
  return conversationRemains(db, userId);
}
