// app/admin/referrals/page.tsx — 친구 초대: 링크가 가입을 데려오는지 · 한 사람이 별을 유난히 많이 받는지. 보기만 한다.
// 집계는 전부 Postgres RPC(20261219010000_admin_referral.sql). 숫자 변환·⚠️ 판정은 lib/admin/referral.ts.
// 🔴 RPC 실패를 0/빈 표로 위장하지 않는다 — 실패한 블록만 LoadFailed, 나머지는 그린다.
import Link from "next/link";
import { getServiceSupabase } from "@/lib/supabase";
import { adminExclusionArray } from "@/lib/admin";
import { CONSENT_VERSIONS } from "@/lib/consent/versions";
import {
  kstDateAxis,
  referralCounts,
  referralDailyRows,
  referralFlag,
  referralPeriod,
  starCostWon,
} from "@/lib/admin/referral";
import LoadFailed from "@/components/admin/LoadFailed";

export const dynamic = "force-dynamic";

const TOP_LIMIT = 20;
const RECENT_LIMIT = 50;
const STUCK_LIMIT = 100;

const PERIODS = [
  { key: "7", label: "최근 7일" },
  { key: "30", label: "최근 30일" },
  { key: "all", label: "전체" },
] as const;

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-lg bg-white/5 p-4">
      <div className="text-[12px] text-white/50">{label}</div>
      <div className="text-2xl font-bold mt-1">{value}</div>
      {sub && <div className="text-[11px] text-white/40 mt-0.5">{sub}</div>}
    </div>
  );
}

// 사람 이름 칸 — id 가 NULL 이면 탈퇴(링크 없음), id 는 있는데 이름이 비면 '(이름 없음)'.
function Person({ id, nickname }: { id: string | null; nickname: string | null }) {
  if (!id) return <span className="text-white/40">(탈퇴)</span>;
  return (
    <Link href={`/admin/users/${id}`} className="text-lilac underline">
      {nickname || "(이름 없음)"}
    </Link>
  );
}

const kstTime = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", hour12: false });

type TopRow = {
  inviter_user_id: string;
  nickname: string | null;
  signups: number | string;
  granted: number | string;
  stars_earned: number | string;
  granted_24h: number | string;
  friends_with_readings: number | string;
};
type RecentRow = {
  id: string;
  created_at: string;
  granted_at: string | null;
  inviter_user_id: string | null;
  inviter_nickname: string | null;
  invitee_user_id: string | null;
  invitee_nickname: string | null;
  invitee_readings: number | string;
  invitee_paid: boolean;
};
type StuckRow = {
  id: string;
  created_at: string;
  inviter_user_id: string | null;
  inviter_nickname: string | null;
  invitee_user_id: string | null;
  invitee_nickname: string | null;
};

export default async function ReferralsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const period = referralPeriod(typeof sp.p === "string" ? sp.p : undefined);

  const supa = getServiceSupabase();
  const p_exclude = adminExclusionArray();

  const [summaryRes, dailyRes, topRes, recentRes, stuckRes] = await Promise.all([
    supa.rpc("admin_referral_summary", { p_since: period.since, p_until: null, p_exclude }),
    supa.rpc("admin_referral_daily", { p_since: period.dailySince, p_exclude }),
    supa.rpc("admin_referral_top_inviters", { p_since: period.since, p_exclude, p_limit: TOP_LIMIT }),
    supa.rpc("admin_referral_recent", { p_exclude, p_limit: RECENT_LIMIT }),
    supa.rpc("admin_referral_stuck", { p_versions: CONSENT_VERSIONS, p_exclude, p_limit: STUCK_LIMIT }),
  ]);

  const summaryFailed = Boolean(summaryRes.error);
  const dailyFailed = Boolean(dailyRes.error);
  const topFailed = Boolean(topRes.error);
  const recentFailed = Boolean(recentRes.error);
  const stuckFailed = Boolean(stuckRes.error);

  const sum = referralCounts((summaryRes.data as Record<string, unknown>[] | null)?.[0]);
  const spentStars = sum.inviteeStars + sum.inviterStars;

  const daily = referralDailyRows(
    (dailyRes.data ?? []) as Record<string, unknown>[],
    kstDateAxis(period.dailySince),
  ).reverse(); // 최신 날이 위

  const top = (topRes.data ?? []) as TopRow[];
  const recent = (recentRes.data ?? []) as RecentRow[];
  const stuck = (stuckRes.data ?? []) as StuckRow[];
  // 막힌 목록은 p_limit 에서 잘린다 — 꽉 찼으면 '이상' 으로 보여 준다(정확한 건수가 아니다).
  const stuckTruncated = stuck.length >= STUCK_LIMIT;
  const stuckCountLabel = `${stuck.length}건${stuckTruncated ? " 이상" : ""}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">친구 초대</h1>
        <p className="text-[13px] text-white/50 mt-1">
          초대 링크가 가입을 데려오는지, 별을 한 사람이 유난히 많이 받는지 — 보기만 하는 화면입니다. 날짜는 KST 자정 기준.
        </p>
        <p className="text-[12px] text-white/40 mt-1">
          탈퇴한 사람의 별·결제는 숫자에서 빠진다(지난 기간 숫자가 줄어들 수 있다).
        </p>
        <div className="flex gap-2 mt-3 text-[13px]">
          {PERIODS.map((o) => (
            <Link
              key={o.key}
              href={`/admin/referrals?p=${o.key}`}
              className={
                o.key === period.key
                  ? "rounded-full bg-white/20 px-3 py-1 font-bold"
                  : "rounded-full bg-white/5 px-3 py-1 text-white/60"
              }
            >
              {o.label}
            </Link>
          ))}
        </div>
      </div>

      {stuckFailed ? (
        <LoadFailed block="별이 막힌 초대(admin_referral_stuck)" />
      ) : (
        stuck.length > 0 && (
          <div className="rounded-lg bg-red-500/20 text-red-300 px-4 py-2 text-[13px] font-bold">
            별이 막힌 초대 {stuckCountLabel} — 아래 목록
          </div>
        )
      )}

      {/* 1. 위 숫자 */}
      {summaryFailed ? (
        <LoadFailed block="초대 요약(admin_referral_summary)" />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <Stat label="링크 연 사람" value={sum.linkOpeners} />
          <Stat label="공유 누른 사람" value={sum.sharers} />
          <Stat label="초대 가입" value={sum.signups} />
          <Stat label="별 받음" value={sum.granted} sub="동의까지 마쳐 별이 나간 초대" />
          <Stat
            label="나간 별"
            value={`⭐ ${spentStars}`}
            sub={`친구 ${sum.inviteeStars} + 초대한 사람 ${sum.inviterStars} · 원가 약 ${starCostWon(spentStars).toLocaleString("ko-KR")}원`}
          />
          <Stat
            label="초대로 온 사람 결제"
            value={`${sum.payers}명`}
            sub={`${sum.paidWon.toLocaleString("ko-KR")}원`}
          />
        </div>
      )}

      {/* 2. 날짜별 표 */}
      <div>
        <h2 className="text-sm text-white/60 mb-1">날짜별</h2>
        {period.key === "all" && (
          <p className="text-[12px] text-white/40 mb-2">전체를 골라도 날짜별 표는 최근 30일만 보여 줍니다.</p>
        )}
        {dailyFailed ? (
          <LoadFailed block="날짜별 초대(admin_referral_daily)" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="text-white/50 text-left">
                <tr>
                  <th className="py-1">날짜</th>
                  <th>링크 연 사람</th>
                  <th>공유 누른 사람</th>
                  <th>초대 가입</th>
                  <th>별 받음</th>
                  <th>나간 별</th>
                  <th>결제(명)</th>
                  <th>결제(원)</th>
                </tr>
              </thead>
              <tbody>
                {daily.map((r) => (
                  <tr key={r.date} className="border-t border-white/10">
                    <td className="py-1.5 whitespace-nowrap">{r.date}</td>
                    <td>{r.linkOpeners}</td>
                    <td>{r.sharers}</td>
                    <td>{r.signups}</td>
                    <td>{r.granted}</td>
                    <td>{r.inviteeStars + r.inviterStars}</td>
                    <td>{r.payers}</td>
                    <td>{r.paidWon.toLocaleString("ko-KR")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. 초대 많이 한 사람 상위 20 */}
      <div>
        <h2 className="text-sm text-white/60 mb-2">
          초대 많이 한 사람 <span className="text-white/35">(상위 {TOP_LIMIT}명 · 선택한 기간)</span>
        </h2>
        {topFailed ? (
          <LoadFailed block="초대 많이 한 사람(admin_referral_top_inviters)" />
        ) : top.length === 0 ? (
          <p className="text-sm text-white/40">이 기간에 초대 가입이 있는 사람이 없어요.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="text-white/50 text-left">
                <tr>
                  <th className="py-1">초대한 사람</th>
                  <th>초대 가입</th>
                  <th>별 받음</th>
                  <th>기간 안 받은 별</th>
                  <th>최근 24시간 별 받음</th>
                  <th>⚠️</th>
                </tr>
              </thead>
              <tbody>
                {top.map((r) => {
                  const granted = Number(r.granted);
                  const granted24h = Number(r.granted_24h);
                  const flag = referralFlag({
                    granted,
                    granted24h,
                    friendsWithReadings: Number(r.friends_with_readings),
                  });
                  return (
                    <tr key={r.inviter_user_id} className="border-t border-white/10">
                      <td className="py-1.5">
                        <Person id={r.inviter_user_id} nickname={r.nickname} />
                      </td>
                      <td>{Number(r.signups)}</td>
                      <td>{granted}</td>
                      <td>⭐ {Number(r.stars_earned)}</td>
                      <td>{granted24h}</td>
                      <td className="text-amber-300">
                        {flag === "burst" && `⚠️ 24시간에 별 받은 친구 ${granted24h}명`}
                        {flag === "no_readings" && `⚠️ 별 받은 친구 ${granted}명 모두 상담 0건`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. 최근 초대 50건 */}
      <div>
        <h2 className="text-sm text-white/60 mb-2">
          최근 초대 <span className="text-white/35">(최근 {RECENT_LIMIT}건)</span>
        </h2>
        {recentFailed ? (
          <LoadFailed block="최근 초대(admin_referral_recent)" />
        ) : recent.length === 0 ? (
          <p className="text-sm text-white/40">아직 초대로 가입한 사람이 없어요.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="text-white/50 text-left">
                <tr>
                  <th className="py-1">가입 시각</th>
                  <th>초대한 사람</th>
                  <th>친구</th>
                  <th>상태</th>
                  <th>친구 상담</th>
                  <th>친구 결제</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((r) => (
                  <tr key={r.id} className="border-t border-white/10">
                    <td className="py-1.5 whitespace-nowrap">{kstTime(r.created_at)}</td>
                    <td>
                      <Person id={r.inviter_user_id} nickname={r.inviter_nickname} />
                    </td>
                    <td>
                      <Person id={r.invitee_user_id} nickname={r.invitee_nickname} />
                    </td>
                    <td>{r.granted_at ? "지급" : "대기"}</td>
                    <td>{Number(r.invitee_readings)}건</td>
                    <td>{r.invitee_paid ? "결제함" : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 5. 별이 막힌 초대 */}
      <div>
        <h2 className="text-sm text-white/60 mb-1">
          별이 막힌 초대 {!stuckFailed && <span className="text-white/35">({stuckCountLabel})</span>}
        </h2>
        <p className="text-[12px] text-white/40 mb-2">
          필수 동의는 마쳤는데 별이 안 나간 초대 — 기간과 상관없이 전부, 오래된 순. 자동으로 다시 지급하지 않습니다.
          {stuckTruncated && ` 가장 오래된 ${STUCK_LIMIT}건만 보여 줍니다.`}
        </p>
        {stuckFailed ? (
          <LoadFailed block="별이 막힌 초대(admin_referral_stuck)" />
        ) : stuck.length === 0 ? (
          <p className="text-sm text-white/40">막힌 초대가 없어요.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="text-white/50 text-left">
                <tr>
                  <th className="py-1">가입 시각</th>
                  <th>초대한 사람</th>
                  <th>친구</th>
                </tr>
              </thead>
              <tbody>
                {stuck.map((r) => (
                  <tr key={r.id} className="border-t border-white/10">
                    <td className="py-1.5 whitespace-nowrap">{kstTime(r.created_at)}</td>
                    <td>
                      <Person id={r.inviter_user_id} nickname={r.inviter_nickname} />
                    </td>
                    <td>
                      <Person id={r.invitee_user_id} nickname={r.invitee_nickname} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
