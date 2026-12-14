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
