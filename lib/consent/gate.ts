import type { SupabaseClient } from "@supabase/supabase-js";
import { CONSENT_EFFECTIVE_AT, CONSENT_VERSIONS, REQUIRED_ITEMS, type ConsentItem } from "./versions";

export type ConsentAction = "granted" | "refused";
export type ConsentRecord = { item: ConsentItem; version: string; action: ConsentAction; created_at?: string };

/** 항목별 가장 최근 기록. 입력 순서에 의존하지 않는다(created_at 우선, 없으면 배열 뒤쪽이 최신). */
function latestByItem(records: ConsentRecord[]): Map<ConsentItem, ConsentRecord> {
  const latest = new Map<ConsentItem, { rec: ConsentRecord; t: number; idx: number }>();
  records.forEach((rec, idx) => {
    const parsed = rec.created_at ? Date.parse(rec.created_at) : NaN;
    const t = Number.isNaN(parsed) ? -Infinity : parsed;
    const cur = latest.get(rec.item);
    if (!cur || t > cur.t || (t === cur.t && idx > cur.idx)) latest.set(rec.item, { rec, t, idx });
  });
  return new Map([...latest].map(([item, v]) => [item, v.rec]));
}

/** 항목별 가장 최근 기록이 현재 버전 granted 가 아니면 미동의. 입력 순서에 의존하지 않는다(created_at 우선, 없으면 배열 뒤쪽이 최신). */
export function computeMissing(records: ConsentRecord[], now: Date): ConsentItem[] {
  if (now.getTime() < CONSENT_EFFECTIVE_AT.getTime()) return [];
  const latest = latestByItem(records);
  return REQUIRED_ITEMS.filter((item) => {
    const rec = latest.get(item);
    return !(rec && rec.action === "granted" && rec.version === CONSENT_VERSIONS[item]);
  });
}

/** 미동의 정리 크론 전용 — 버전은 보지 않는다. 필수 항목마다 가장 최근 기록이 granted 면(옛 버전이어도) 동의한 회원.
 *  약관 버전을 올린 다음 날 어제 동의한 회원을 지우지 않기 위해서다. 게이트·API 판정은 computeMissing 을 쓴다. */
export function grantedAnyVersion(records: ConsentRecord[]): boolean {
  const latest = latestByItem(records);
  return REQUIRED_ITEMS.every((item) => latest.get(item)?.action === "granted");
}

/** 민감정보 항목의 가장 최근 기록이 거부(refused)면 그 시각, 아니면 null — 버전은 보지 않는다.
 *  '회원이 직접 끈 상태'만 가린다. 약관 버전을 올려 다시 동의가 필요한 회원(최근 기록이 옛 버전 granted)은 null 이다 */
export function sensitiveRefusedAt(records: ConsentRecord[]): string | null {
  const rec = latestByItem(records).get("sensitive");
  return rec?.action === "refused" ? (rec.created_at ?? "") : null;
}

/** 가입 동의를 마친 적이 있다 — 필수 항목마다 동의(granted) 기록이 하나라도 있으면(버전·그 뒤 철회 무관).
 *  신규 회원 자동 탈퇴와 '가입 취소' 판정 전용: 가입 때 동의하고 나중에 마이 > 동의 관리에서 끈 회원은
 *  가입을 마친 회원이다 — 계정·별은 남긴다(민감정보 동의서 5). */
export function completedSignupConsent(records: ConsentRecord[]): boolean {
  return REQUIRED_ITEMS.every((item) => records.some((r) => r.item === item && r.action === "granted"));
}

/** 회원의 필수 항목 동의 기록 전부. DB 오류는 던진다 */
export async function getConsentRecords(db: SupabaseClient, userId: string): Promise<ConsentRecord[]> {
  const { data, error } = await db
    .from("user_consents")
    .select("item, version, action, created_at")
    .eq("user_id", userId)
    .in("item", [...REQUIRED_ITEMS]);
  if (error) throw new Error(`user_consents 조회 실패: ${error.message}`);
  return (data ?? []) as ConsentRecord[];
}

// DB 오류는 던진다 — 실패 시 열어줄지 막을지는 호출자가 정한다(게이트 API 는 오류를 "동의함"으로 답하면 안 된다).
export async function getMissingConsents(db: SupabaseClient, userId: string, now: Date = new Date()): Promise<ConsentItem[]> {
  return computeMissing(await getConsentRecords(db, userId), now);
}

export async function recordConsents(
  db: SupabaseClient,
  userId: string,
  items: ConsentItem[],
  action: ConsentAction,
  ctx: { screen: string; platform: "web" | "ios" | "android" },
): Promise<void> {
  if (items.length === 0) return;
  const rows = items.map((item) => ({
    user_id: userId,
    item,
    version: CONSENT_VERSIONS[item],
    action,
    screen: ctx.screen,
    platform: ctx.platform,
  }));
  const { error } = await db.from("user_consents").insert(rows);
  if (error) throw new Error(`user_consents 기록 실패: ${error.message}`);
}
