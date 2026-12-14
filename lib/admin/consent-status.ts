// 어드민 동의 현황 — 회원 상세의 항목별 판정과 목록 위 표의 숫자 정리.
// 설계: docs/superpowers/specs/2026-12-12-어드민-동의-현황-design.md
import { CONSENT_VERSIONS, REQUIRED_ITEMS, type ConsentItem } from "@/lib/consent/versions";

export type ConsentRecord = {
  item: string;
  action: "granted" | "refused";
  version: string;
  screen: string;
  platform: string;
  created_at: string;
};

// 항목별 가장 최근 기록. 모르는 항목은 버린다.
export function latestByItem(rows: ConsentRecord[]): Map<ConsentItem, ConsentRecord> {
  const out = new Map<ConsentItem, ConsentRecord>();
  for (const r of rows) {
    if (!(REQUIRED_ITEMS as readonly string[]).includes(r.item)) continue;
    const item = r.item as ConsentItem;
    const cur = out.get(item);
    if (!cur || r.created_at > cur.created_at) out.set(item, r);
  }
  return out;
}

export type ItemStatus = { kind: "granted" | "old" | "refused" | "none"; label: string };

// 게이트(lib/consent/gate.ts)와 같은 기준 — 지금 버전 동의만 '동의'.
export function itemStatus(rec: ConsentRecord | undefined, item: ConsentItem): ItemStatus {
  if (!rec) return { kind: "none", label: "아직 안 함" };
  if (rec.action === "refused") return { kind: "refused", label: "거부" };
  if (rec.version === CONSENT_VERSIONS[item]) return { kind: "granted", label: "동의" };
  return { kind: "old", label: `옛 약관 동의(${rec.version})` };
}

// 필수 3개 모두 지금 버전 동의 = 상담을 쓸 수 있는 회원(admin_consent_summary 의 all_granted 와 같은 정의).
export function allGranted(rows: ConsentRecord[]): boolean {
  const latest = latestByItem(rows);
  return REQUIRED_ITEMS.every((item) => itemStatus(latest.get(item), item).kind === "granted");
}

export type AdminConsent = { createdAt: string; records: ConsentRecord[] };

// 대시보드 '신규 가입' 옆 동의 완료 수. 가입 칸은 어드민 계정을 빼고 세므로 여기서도 뺀다.
// todayRows = admin_consent_summary(p_cutoff = 오늘 0시) → 신규 줄 = 오늘 가입. allRows = 시행 시각 기준 → 기존+신규 = 누적.
export function consentedSignups(
  todayRows: unknown[] | null,
  allRows: unknown[] | null,
  admins: AdminConsent[],
  todayIso: string,
): { today: number; all: number } {
  const t = normalizeSummary(todayRows);
  const a = normalizeSummary(allRows);
  const done = admins.filter((x) => allGranted(x.records));
  const doneToday = done.filter((x) => Date.parse(x.createdAt) >= Date.parse(todayIso)).length;
  return {
    today: Math.max(0, t.new.all_granted - doneToday),
    all: Math.max(0, a.existing.all_granted + a.new.all_granted - done.length),
  };
}

const SCREEN_LABEL: Record<string, string> = { consent_gate: "동의 화면", mypage: "동의 관리" };
export const screenLabel = (s: string) => SCREEN_LABEL[s] ?? s;

const FIELDS = [
  "members", "all_granted", "age14_granted", "terms_granted",
  "sensitive_granted", "sensitive_refused", "ad_granted", "ad_withdrawn",
] as const;
export type SummaryRow = Record<(typeof FIELDS)[number], number>;

// admin_consent_summary 결과 → 기존·신규 두 줄. 없는 줄은 0으로 채운다(시행 전엔 신규가 0명).
export function normalizeSummary(rows: unknown[] | null): { existing: SummaryRow; new: SummaryRow } {
  const blank = (): SummaryRow => Object.fromEntries(FIELDS.map((f) => [f, 0])) as SummaryRow;
  const out = { existing: blank(), new: blank() };
  for (const raw of rows ?? []) {
    const r = raw as Record<string, unknown>;
    const key = r.cohort === "existing" ? "existing" : r.cohort === "new" ? "new" : null;
    if (!key) continue;
    for (const f of FIELDS) out[key][f] = Number(r[f] ?? 0) || 0;
  }
  return out;
}

export function pct(n: number, total: number): string {
  if (total <= 0) return "—";
  return `${Math.round((n / total) * 100)}%`;
}
