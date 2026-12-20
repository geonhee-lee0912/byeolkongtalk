// lib/admin/referral.ts — 친구 초대 어드민 집계 RPC 행 → 숫자·⚠️ 판정·대시보드 한 줄. 순수 함수.
import { daysAgoKstIso, kstDate } from "../admin-time.ts";
import { ASSUMED_FREE_STAR_COST_WON } from "../admin.ts";

/** ⚠️ 기준 — 한 곳. burst: 최근 24시간 별 받은 친구가 이 수 초과 · no_readings: 별 받은 친구가 이 수 이상인데 상담 전부 0 */
export const REFERRAL_FLAG = { burst24h: 5, minGrantedNoReadings: 3 } as const;

export type ReferralCounts = {
  linkOpeners: number; sharers: number; signups: number; granted: number;
  inviteeStars: number; inviterStars: number; payers: number; paidWon: number;
};

const COLUMNS: [keyof ReferralCounts, string][] = [
  ["linkOpeners", "link_openers"], ["sharers", "sharers"], ["signups", "signups"], ["granted", "granted"],
  ["inviteeStars", "invitee_stars"], ["inviterStars", "inviter_stars"], ["payers", "payers"], ["paidWon", "paid_won"],
];

/** RPC 한 행(snake_case, BIGINT 는 문자열일 수 있다) → 숫자. 행이 없거나 칸이 비면 0. */
export function referralCounts(row: Record<string, unknown> | undefined): ReferralCounts {
  const out = {} as ReferralCounts;
  for (const [key, col] of COLUMNS) out[key] = Number(row?.[col] ?? 0) || 0;
  return out;
}

/** 날짜별 행을 주어진 날짜 축 순서로 — 활동이 없어 RPC 가 행을 안 준 날은 0. */
export function referralDailyRows(
  rows: Record<string, unknown>[],
  dates: string[],
): ({ date: string } & ReferralCounts)[] {
  const byDate = new Map(rows.map((r) => [String(r.d), r]));
  return dates.map((date) => ({ date, ...referralCounts(byDate.get(date)) }));
}

/** since(KST 자정 ISO)가 속한 날부터 오늘(KST)까지 YYYY-MM-DD 오름차순. */
export function kstDateAxis(sinceIso: string, now: Date = new Date()): string[] {
  const last = kstDate(now.toISOString());
  const out: string[] = [];
  const d = new Date(`${kstDate(sinceIso)}T00:00:00Z`);
  for (let s = d.toISOString().slice(0, 10); s <= last; s = d.toISOString().slice(0, 10)) {
    out.push(s);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** burst 가 먼저 — 둘 다 걸리면 burst. */
export function referralFlag(r: { granted: number; granted24h: number; friendsWithReadings: number }): "burst" | "no_readings" | null {
  if (r.granted24h > REFERRAL_FLAG.burst24h) return "burst";
  if (r.granted >= REFERRAL_FLAG.minGrantedNoReadings && r.friendsWithReadings === 0) return "no_readings";
  return null;
}

/** 원가 = 별 × 가정 단가(lib/admin.ts) */
export function starCostWon(stars: number): number {
  return stars * ASSUMED_FREE_STAR_COST_WON;
}

export function dashboardReferralLine(today: ReferralCounts, yesterday: ReferralCounts): string {
  return `친구 초대 — 오늘 가입 ${today.signups} · 별 받음 ${today.granted} · 링크 연 사람 ${today.linkOpeners} (어제 가입 ${yesterday.signups} · 별 받음 ${yesterday.granted} · 링크 연 사람 ${yesterday.linkOpeners})`;
}

export type ReferralPeriod = { key: "7" | "30" | "all"; since: string | null; dailySince: string };

/** 기본·모르는 값은 "7". 날짜별 표는 'all' 일 때만 30일로 자른다. */
export function referralPeriod(p: unknown): ReferralPeriod {
  if (p === "all") return { key: "all", since: null, dailySince: daysAgoKstIso(29) };
  if (p === "30") { const since = daysAgoKstIso(29); return { key: "30", since, dailySince: since }; }
  const since = daysAgoKstIso(6);
  return { key: "7", since, dailySince: since };
}
