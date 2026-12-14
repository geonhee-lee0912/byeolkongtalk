// components/admin/ConsentSummary.tsx — 회원 목록 위 동의 현황 표(기존·신규 회원별).
// 숫자는 admin_consent_summary 가 DB 안에서 센다(1,000줄 절단 회피). 설계: 2026-12-12-어드민-동의-현황-design.md
import { getServiceSupabase } from "@/lib/supabase";
import { CONSENT_EFFECTIVE_AT, CONSENT_VERSIONS } from "@/lib/consent/versions";
import { normalizeSummary, pct, type SummaryRow } from "@/lib/admin/consent-status";
import LoadFailed from "@/components/admin/LoadFailed";

function Cell({ n, total, extra }: { n: number; total: number; extra?: string }) {
  return (
    <td className="pr-4 py-1.5">
      {n.toLocaleString()} <span className="text-white/40">({pct(n, total)})</span>
      {extra && <span className="text-white/40"> · {extra}</span>}
    </td>
  );
}

function Row({ label, r }: { label: string; r: SummaryRow }) {
  return (
    <tr className="border-t border-white/5">
      <td className="pr-4 py-1.5 text-white/70">{label}</td>
      <td className="pr-4 py-1.5">{r.members.toLocaleString()}</td>
      <Cell n={r.all_granted} total={r.members} />
      <Cell n={r.age14_granted} total={r.members} />
      <Cell n={r.terms_granted} total={r.members} />
      <Cell n={r.sensitive_granted} total={r.members} extra={`거부 ${r.sensitive_refused.toLocaleString()}`} />
      <Cell n={r.ad_granted} total={r.members} extra={`철회 ${r.ad_withdrawn.toLocaleString()}`} />
    </tr>
  );
}

export default async function ConsentSummary() {
  const { data, error } = await getServiceSupabase().rpc("admin_consent_summary", {
    p_cutoff: CONSENT_EFFECTIVE_AT.toISOString(),
    p_versions: CONSENT_VERSIONS,
  });
  const cutoff = CONSENT_EFFECTIVE_AT.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
  return (
    <section className="rounded bg-white/5 p-3">
      <div className="text-sm text-white/60 mb-2">
        동의 현황 <span className="text-white/40">· 시행 {cutoff} 기준 — 전에 가입하면 기존, 뒤에 가입하면 신규</span>
      </div>
      {error ? (
        <LoadFailed block="admin_consent_summary" />
      ) : (
        (() => {
          const s = normalizeSummary(data as unknown[] | null);
          return (
            <div className="overflow-x-auto">
              <table className="text-sm whitespace-nowrap">
                <thead className="text-white/50 text-left">
                  <tr>
                    <th className="pr-4 py-1 font-normal"></th>
                    <th className="pr-4 py-1 font-normal">회원</th>
                    <th className="pr-4 py-1 font-normal">필수 모두 동의</th>
                    <th className="pr-4 py-1 font-normal">만 14세</th>
                    <th className="pr-4 py-1 font-normal">이용약관</th>
                    <th className="pr-4 py-1 font-normal">민감정보</th>
                    <th className="pr-4 py-1 font-normal">광고 수신</th>
                  </tr>
                </thead>
                <tbody>
                  <Row label="기존 회원" r={s.existing} />
                  <Row label="신규 회원" r={s.new} />
                </tbody>
              </table>
            </div>
          );
        })()
      )}
    </section>
  );
}
