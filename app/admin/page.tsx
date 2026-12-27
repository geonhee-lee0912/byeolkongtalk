// app/admin/page.tsx — 대시보드.
import Link from "next/link";
import { getServiceSupabase } from "@/lib/supabase";
import { dashboardReferralLine, referralCounts } from "@/lib/admin/referral";
import { adminExclusionList, adminExclusionArray } from "@/lib/admin";
import { Stat, Delta } from "@/components/admin/Stat";
import { dashboardSplits, trafficSplit, dashboardInstallLine, dashboardFirstOpenLine } from "@/lib/admin/platform";
// 🔴 조회 실패를 0/빈 배열로 위장하지 않는다 — 규칙은 컴포넌트 헤더 주석 참조
import LoadFailed from "@/components/admin/LoadFailed";
import { CONSENT_EFFECTIVE_AT, CONSENT_VERSIONS } from "@/lib/consent/versions";
import { consentedSignups, pct } from "@/lib/admin/consent-status";
import { startOfTodayKstIso, kstDate, daysAgoKstIso } from "@/lib/admin-time";
import {
  fillTrafficAxis,
  pickTodayYesterday,
  buildVisitorMix,
  pickTodayVisitorMix,
} from "@/lib/analytics/traffic";
import { ContributionHero } from "@/components/admin/ContributionHero";
import { BandGauge } from "@/components/admin/BandGauge";
import {
  computeBand,
  costCoverage,
  pickBandAxis,
  dailyValues,
  adSpendStaleDays,
  type DailyPnl,
} from "@/lib/admin/band";
import { AlertStrip } from "@/components/admin/daily/AlertStrip";
import { SurveyInbox } from "@/components/admin/daily/SurveyInbox";
import { PaymentsToday } from "@/components/admin/daily/PaymentsToday";
import { PayRateTable } from "@/components/admin/daily/PayRateTable";
import { PeriodPayersTable } from "@/components/admin/daily/PeriodPayersTable";
import { CreativeTable } from "@/components/admin/daily/CreativeTable";
import { loadDaily } from "@/lib/admin/daily-load";
import { subscriptionLine } from "@/lib/admin/daily";

export const dynamic = "force-dynamic";

async function loadStats() {
  const supa = getServiceSupabase();
  const today = startOfTodayKstIso(); // KST 자정 — 어드민 전 화면 공통 기준 (lib/admin-time.ts)
  const yesterday = new Date(Date.parse(today) - 86400000).toISOString();
  // 어드민(운영자) 활동은 KPI 에서 제외 — 테스트 결제/리딩 지표 오염 방지
  const excl = adminExclusionList(); // PostgREST in-리스트 문자열 (빈 목록이면 null)
  const p_exclude = adminExclusionArray(); // RPC 인자용 uuid[] (빈 배열이면 SQL 이 알아서 통과)
  // [s, u) 반개구간. 둘 다 생략 시 날짜 필터 없이 전체(누적) 집계
  const cnt = (t: string, idCol: string, s?: string, u?: string) => {
    let q = supa.from(t).select("id", { count: "exact", head: true });
    if (s) q = q.gte("created_at", s);
    if (u) q = q.lt("created_at", u);
    if (excl) q = q.not(idCol, "in", excl);
    return q;
  };
  // 매출(오늘/어제/누적) — 세 창을 SUM RPC 한 방으로. 이전 구현은 payments 행을 세 번 끌어와
  // 앱에서 reduce 했는데, 누적 갈래는 날짜 필터가 없어 결제 건수와 1:1 로 자라 Supabase
  // `Max rows`(서버 강제 상한, `.limit()` 을 조용히 덮어쓴다)에 닿을 다음 차례였다.
  // 합계는 반환이 항상 1행이라 cap 개념 자체가 소멸한다. 창 정의는 RPC 안: today = >= p_today,
  // yesterday = [p_yesterday, p_today), all = 날짜 필터 없음 — 구 pay() 3콜과 동일하다.
  // 오늘/어제 리딩은 종목별로 센다 — 오늘의 운세가 별마루(별도 테이블)로 옮겨간 뒤(2026-09-28)
  // readings 전체 한 칸은 사실상 타로톡만 남아 별마루·사주 운세가 안 보였다.
  // 고민 상담 · 타로 = 타로 상담(운세 리포트 제외 · emotion_tag NULL 은 3값 논리라 명시) /
  // 고민 상담 · 사주 = 사주 대화 + 옛 사주 상담(같은 식, consultation_type='saju' — 운영자 12-14) / 사주 운세 = fortune: 리포트 /
  // 별마루 = 오늘 사주 리포트 + 오늘 타로 뽑기 + 우리 오늘(각 테이블 created_at 기준, 그날 만들어진 것).
  // 연애 상담·시뮬(readings 의 나머지)은 이 줄에서 빠진다 — 누적 칸은 여전히 readings 전체.
  type Kind = "tarot" | "saju" | "fortune" | "bm_report" | "bm_card" | "bm_pair";
  const KIND_TABLE: Record<Kind, string> = {
    tarot: "readings", saju: "readings", fortune: "readings",
    bm_report: "byeolmaru_daily_report", bm_card: "byeolmaru_daily_card", bm_pair: "byeolmaru_pair_narrative",
  };
  const kindCnt = (k: Kind, s: string, u?: string) => {
    // 별마루 테이블엔 id 컬럼이 없다 → "*" head count
    let q = supa.from(KIND_TABLE[k]).select("*", { count: "exact", head: true }).gte("created_at", s);
    if (u) q = q.lt("created_at", u);
    if (k === "tarot" || k === "saju") q = q.eq("consultation_type", k).or("emotion_tag.is.null,emotion_tag.not.like.fortune:*");
    if (k === "fortune") q = q.like("emotion_tag", "fortune:%");
    if (excl) q = q.not("user_id", "in", excl);
    return q;
  };
  const KINDS: Kind[] = ["tarot", "saju", "fortune", "bm_report", "bm_card", "bm_pair"];
  const kindRes = await Promise.all(KINDS.flatMap((k) => [kindCnt(k, today), kindCnt(k, yesterday, today)]));
  const readingsFailed = kindRes.some((r) => Boolean(r.error));
  const kindVal = (k: Kind, day: 0 | 1) => kindRes[KINDS.indexOf(k) * 2 + day].count ?? 0;
  const readingsBy = (day: 0 | 1) => {
    const bm = { report: kindVal("bm_report", day), card: kindVal("bm_card", day), pair: kindVal("bm_pair", day) };
    return { tarot: kindVal("tarot", day), saju: kindVal("saju", day), fortune: kindVal("fortune", day), byeolmaru: bm.report + bm.card + bm.pair, bm };
  };

  const [tu, yu, au, tr, ar, revRes, errs, sens, platRes] = await Promise.all([
    cnt("users", "id", today), cnt("users", "id", yesterday, today), cnt("users", "id"),
    // tr = 오늘 readings 전체 — 누적 칸의 "어제까지"(누적 − 오늘) 계산용. 종목별 칸과 정의가 달라 따로 센다
    cnt("readings", "user_id", today), cnt("readings", "user_id"),
    supa.rpc("admin_dashboard_revenue", { p_exclude, p_today: today, p_yesterday: yesterday }),
    // 고장 신호 줄은 대응이 필요한 error·warn 만 센다 — info 는 "설계된 정상 신호"라 매일 빨간 줄을 켠다
    // (어드민 메뉴 뱃지 app/admin/layout.tsx 와 같은 기준).
    supa.from("error_logs").select("id", { count: "exact", head: true }).is("resolved_at", null).in("level", ["error", "warn"]),
    supa.from("sensitive_alerts").select("id", { count: "exact", head: true }).is("reviewed_at", null),
    // 웹/앱 나눠 보기 — 위 칸들과 **같은 정의**를 일어난 곳으로 나눈 것(웹+앱 = 칸). 구독 행(win7)도 돌려주지만 대시보드는 이제 안 쓴다(12-19 구독 칸을 한 줄로).
    supa.rpc("admin_dashboard_platform", { p_today: today, p_yesterday: yesterday, p_win7: daysAgoKstIso(6), p_exclude }),
  ]);
  const platFailed = Boolean(platRes.error);
  const sp = dashboardSplits((platRes.data ?? []) as Record<string, unknown>[]);
  const BM = ["bm_report", "bm_card", "bm_pair"];
  // 조회 실패면 null — 카드는 "웹 0 · 앱 0" 으로 위장하지 않고 그 줄만 뺀다.
  const split = platFailed ? null : {
    // '오늘' 칸만 앱을 iOS·안드로 나눈다(true) — 누적은 OS 칸(20261214050000) 생기기 전 기록이라 그대로 웹·앱
    signups: { today: sp.get("signups", "today", true), all: sp.get("signups", "all") },
    tarot: sp.get("tarot", "today", true), saju: sp.get("saju", "today", true), fortune: sp.get("fortune", "today", true), byeolmaru: sp.sum(BM, "today", true),
    revenue: { today: sp.get("revenue", "today", true), all: sp.get("revenue", "all") },
    readingsAll: sp.get("readings", "all"),
  };
  // 신규 가입 옆 '동의 완료' — 가입 칸은 로그인 때 생긴 계정 수라 동의 화면에서 나간 사람도 든다(운영자 12-14).
  // 동의 완료 = 필수 3개 모두 지금 버전 동의(회원 목록 '동의 현황'과 같은 함수·정의). 숫자는 DB 안에서 센다.
  // 어드민 계정은 가입 칸처럼 함수 안에서 뺀다(p_exclude).
  // 오늘 기준 = 오늘 0시와 시행 시각 중 늦은 쪽 — 시행일 오전 옛 화면으로 가입한 사람을 '동의 안 함'에 넣지 않는다.
  const consentToday = new Date(Math.max(Date.parse(today), CONSENT_EFFECTIVE_AT.getTime())).toISOString();
  // 동의 화면 '가입 취소' — 계정이 지워져 위 숫자엔 없다. 탈퇴 원장 source 로 센다(어드민 계정은 원장에 user_id 가 없어 못 뺀다).
  const gateCancelCnt = (s?: string) => {
    let q = supa.from("account_withdrawals").select("id", { count: "exact", head: true }).eq("source", "consent_gate");
    if (s) q = q.gte("withdrawn_at", s);
    return q;
  };
  const [cToday, cAll, gcToday, gcAll] = await Promise.all([
    supa.rpc("admin_consent_summary", { p_cutoff: consentToday, p_versions: CONSENT_VERSIONS, p_exclude }),
    supa.rpc("admin_consent_summary", { p_cutoff: CONSENT_EFFECTIVE_AT.toISOString(), p_versions: CONSENT_VERSIONS, p_exclude }),
    gateCancelCnt(today),
    gateCancelCnt(),
  ]);
  const consentFailed = Boolean(cToday.error || cAll.error);
  const consented = consentFailed ? null : consentedSignups(cToday.data as unknown[] | null, cAll.data as unknown[] | null);
  const gateCancelFailed = Boolean(gcToday.error || gcAll.error);
  const gateCancel = gateCancelFailed ? null : { today: gcToday.count ?? 0, all: gcAll.count ?? 0 };

  // BIGINT 는 PostgREST 를 지나며 문자열로 온다 → Number() 필수
  // 🔴 `?? 0` 은 "쿼리 실패"와 "진짜 0원"을 구분 불가능하게 만든다 — 실패 여부를 따로 들고
  //    올라가 화면이 0 대신 경고를 그리게 한다. 실패 판정은 /api/admin/traffic 과 같은 방식(.error).
  const revenueFailed = Boolean(revRes.error);
  const revRow = ((revRes.data ?? []) as { today_won: number; yesterday_won: number; all_won: number }[])[0];
  const revenue = {
    today: Number(revRow?.today_won ?? 0),
    yesterday: Number(revRow?.yesterday_won ?? 0),
    all: Number(revRow?.all_won ?? 0),
  };

  // 오늘 UV/PV + 방문자 구성 — /admin/traffic 과 **같은 RPC** 를 창만 좁혀(2일) 재사용한다.
  // 이전 구현은 page_views 원본을 .limit(100000) 으로 받아 앱에서 집계했는데, Supabase
  // `Max rows`(서버 강제 상한)가 그 limit 을 조용히 덮어써 값이 잘렸다(2026-07-28 사고).
  // 봇 제외 · 어드민 제외(3값 논리) · KST 자정 버킷은 전부 RPC 안에 있다.
  // ⚠️ p_since 는 어제 시작이지만 admin_traffic_visitor_mix 의 prev 는 **전체 테이블** 기준이라
  //    2일 창에서도 "그제 왔던 사람"이 연속으로 정확히 잡힌다. 이게 RPC 로 옮긴 실질 이득이다 —
  //    이전 구조로는 2일치 행만 받아 계산 자체가 불가능했다.
  // ⚠️ visitor_mix 의 UV 는 **세션 시작 귀속**이라 trend 의 UV(페이지뷰 귀속)와 하루 1명 수준으로
  //    다를 수 있다. 두 지표를 같은 값으로 기대하지 말 것 — 자세한 근거는 RPC 주석.
  const todayBucket = kstDate(new Date().toISOString());
  // 친구 초대 한 줄(admin_referral_summary)도 같이 부른다 — 오늘 [today, ∞) · 어제 [yesterday, today).
  const [trendRes, mixRes, refToday, refYesterday] = await Promise.all([
    supa.rpc("admin_traffic_trend", { p_since: yesterday, p_exclude }),
    supa.rpc("admin_traffic_visitor_mix", { p_since: yesterday, p_exclude }),
    supa.rpc("admin_referral_summary", { p_since: today, p_until: null, p_exclude }),
    supa.rpc("admin_referral_summary", { p_since: yesterday, p_until: today, p_exclude }),
  ]);
  const trafficFailed = Boolean(trendRes.error) || Boolean(mixRes.error);
  // 한쪽이라도 실패면 줄 대신 경고(0 위장 금지)
  const referralFailed = Boolean(refToday.error || refYesterday.error);
  const referralLine = referralFailed
    ? null
    : dashboardReferralLine(
        referralCounts(((refToday.data ?? []) as Record<string, unknown>[])[0]),
        referralCounts(((refYesterday.data ?? []) as Record<string, unknown>[])[0]),
      );
  const pv = pickTodayYesterday(
    fillTrafficAxis(
      ((trendRes.data ?? []) as { bucket: string; uv: number; pv: number }[]).map((r) => ({
        date: r.bucket,
        uv: Number(r.uv),
        pv: Number(r.pv),
      })),
      2,
      todayBucket
    )
  );
  const mixToday = pickTodayVisitorMix(
    buildVisitorMix(
      (
        (mixRes.data ?? []) as {
          bucket: string;
          uv: number;
          new_uv: number;
          streak_uv: number;
          back_uv: number;
        }[]
      ).map((r) => ({
        date: r.bucket,
        uv: Number(r.uv),
        newUv: Number(r.new_uv),
        streakUv: Number(r.streak_uv),
        backUv: Number(r.back_uv),
      }))
    )
  );

  return {
    // ⚠️ uv(페이지뷰 귀속)와 mixUv(세션 시작 귀속)는 분모가 다르다 — 화면에서 mixUv 를 함께
    //    보여줘야 "신규+재방문 이 UV 와 안 맞는다"는 오독이 안 생긴다.
    today: { uv: pv.today.uv, pv: pv.today.pv, mixUv: mixToday.uv, newUv: mixToday.newUv, returningUv: mixToday.returningUv, newUsers: tu.count ?? 0, readings: readingsBy(0), readingsAll: tr.count ?? 0, revenueWon: revenue.today },
    yesterday: { uv: pv.yesterday.uv, pv: pv.yesterday.pv, newUsers: yu.count ?? 0, readings: readingsBy(1), revenueWon: revenue.yesterday },
    all: { newUsers: au.count ?? 0, readings: ar.count ?? 0, revenueWon: revenue.all },
    alerts: { unresolvedErrors: errs.count ?? 0, unreviewedSensitive: sens.count ?? 0 },
    split,
    consented,
    gateCancel,
    // 실패한 RPC 블록. 화면이 0 대신 "—" + 경고 한 줄을 그리는 데 쓴다.
    referralLine,
    failed: { referral: referralFailed, revenue: revenueFailed, traffic: trafficFailed, readings: readingsFailed, alerts: Boolean(errs.error || sens.error), platform: platFailed, consent: consentFailed, gateCancel: gateCancelFailed },
  };
}

// 밴드 = 최근 8주(오늘 포함 56일)의 하루 값 분포. 마지막 줄이 오늘이다(admin_layer1_pnl 은 빈 날도 줄을 준다).
const BAND_DAYS = 56;

async function loadLayer1() {
  const supa = getServiceSupabase();
  const p_exclude = adminExclusionArray();
  const since = daysAgoKstIso(BAND_DAYS - 1);

  // 12-19 운영자: 흐름·단가·매출의 질·가드레일 칸을 뺐다 → 그 집계(admin_layer1_flow·unit·quality·guard)는 더 안 부른다.
  // 함수와 계산 코드(lib/admin/layer1.ts)는 남겨 뒀다 — 되살릴 때 여기 한 줄씩.
  const pnlRes = await supa.rpc("admin_layer1_pnl", { p_since: since, p_exclude });

  // 🔴 NUMERIC 은 PostgREST 를 지나며 **문자열**로 온다 — BIGINT 와 같은 함정이다.
  //    Number() 를 빼면 cost 가 문자열 연결("0" + "12")로 더해져 조용히 틀린다.
  const days: DailyPnl[] = ((pnlRes.data ?? []) as Record<string, string>[]).map((r) => ({
    bucket: r.bucket,
    revenueWon: Number(r.revenue_won),
    adSpendWon: Number(r.ad_spend_won),
    adRows: Number(r.ad_rows),
    apiCostWon: Number(r.api_cost_won),
    costRows: Number(r.cost_rows),
  }));

  // 기여 = 오늘 하루(KST 자정부터 지금까지 — 운영자 12-27, 전엔 최근 7일 합).
  // slice(-1) 로 받는다 — 조회가 실패해 days 가 비어도 여기서 죽지 않는다(그땐 화면이 '불러오지 못함'만 그린다).
  const todayRows = days.slice(-1);
  const coverage = costCoverage(todayRows);
  const axis = pickBandAxis(days);
  const values = dailyValues(days, axis);
  const band = computeBand(values);

  return {
    today: {
      revenueWon: todayRows.reduce((s, d) => s + d.revenueWon, 0),
      adSpendWon: todayRows.reduce((s, d) => s + d.adSpendWon, 0),
      apiCostWon: todayRows.reduce((s, d) => s + d.apiCostWon, 0),
    },
    coverage,
    axis,
    values,
    band,
    // 오늘 광고비 줄이 아직 없다(매시 동기화 전 · 광고를 안 돌린 날) — 그만큼 기여가 과대로 보인다.
    adMissing: adSpendStaleDays(todayRows) > 0,
    failed: { pnl: Boolean(pnlRes.error) },
  };
}

export default async function AdminDashboard() {
  const [s, L1, D] = await Promise.all([loadStats(), loadLayer1(), loadDaily()]);
  return (
    <div className="space-y-8">
      <h1 className="text-xl font-bold">대시보드</h1>

      {/* 기여(오늘 하루 · 12-27) — 맨 위(운영자 12-19 두 번째: 전처럼 기여를 제일 위로) */}
      <section>
        {L1.failed.pnl && <LoadFailed className="mb-3" block="손익(admin_layer1_pnl)" />}
        {!L1.failed.pnl && (
          <>
            <ContributionHero
              revenueWon={L1.today.revenueWon}
              adSpendWon={L1.today.adSpendWon}
              apiCostWon={L1.today.apiCostWon}
              costRecorded={L1.coverage.full}
              adMissing={L1.adMissing}
            />
            {L1.band ? (
              <BandGauge
                band={L1.band}
                values={L1.values}
                axis={L1.axis}
                heroIncludesCost={L1.coverage.full}
              />
            ) : (
              <div className="text-[12px] text-white/40 mt-3">
                밴드는 하루 값이 8개 이상 모여야 그린다 (현재 {L1.values.length}개).
              </div>
            )}
          </>
        )}
      </section>

      <section>
        {/* 🔴 기여 바로 아래 — 매일 먼저 보는 값(2026-09-28 사용자 요청 · 12-19 순서 다시).
            ⚠️ 창이 다르다: 이 칸과 위 기여는 **오늘 하루**, 아래 결제율·광고 소재는 **7일**이다. 나란히 놓고 빼거나 비교하지 말 것. */}
        <h2 className="text-sm text-white/60 mb-1">오늘 <span className="text-white/35">(KST 자정 기준)</span></h2>
        <p className="text-[11px] text-white/35 mb-3">
          웹 · 앱 = 일어난 곳 — 가입은 가입 직후 첫 방문 · 상담·구독은 그 시각의 방문 · 매출은 결제 수단(애플·구글 = 앱) · 앱 흔적이 없으면 웹 ·
          앱은 iOS · 안드로 나눈다(앱이 알려 준 기기 · 매출은 애플 = iOS, 구글 = 안드) · 기기 기록 전의 앱 기록은 OS 모름
        </p>
        {s.failed.revenue && <LoadFailed className="mb-3" block="매출(admin_dashboard_revenue)" />}
        {s.failed.traffic && (
          <LoadFailed className="mb-3" block="UV/PV·방문자 구성(admin_traffic_trend · admin_traffic_visitor_mix)" />
        )}
        {/* 순서: 성과(가입 → 리딩 → 매출) 먼저, 트래픽(UV·PV)은 뒤. 매일 먼저 보는 값을
            왼쪽에 두는 배치 (퍼널 순서보다 판독 빈도 우선). UV/PV 는 봇 제외·어드민 제외 집계로
            /admin/traffic 과 같은 정의 (자세한 분해는 그 화면)
            ⚠️ 탈퇴는 대시보드에 없다 — 12-19 펼치는 칸(2층)을 뺐다. 계산은 app/api/admin/layer2/route.ts 의 withdrawal 절에 남아 있다. */}
        {s.failed.readings && <LoadFailed className="mb-3" block="종목별 리딩(readings · byeolmaru_*)" />}
        {s.failed.platform && <LoadFailed className="mb-3" block="웹/앱 나누기(admin_dashboard_platform)" />}
        {s.failed.consent && <LoadFailed className="mb-3" block="동의 완료(admin_consent_summary)" />}
        {s.failed.gateCancel && <LoadFailed className="mb-3" block="동의 화면 가입 취소(account_withdrawals)" />}
        <div className="grid grid-cols-2 md:grid-cols-4 2xl:grid-cols-8 gap-3">
          <Stat
            label="신규 가입"
            value={s.today.newUsers}
            split={s.split?.signups.today}
            sub={
              <>
                <div>동의 완료 {s.consented ? `${s.consented.today.toLocaleString()} (${pct(s.consented.today, s.today.newUsers)})` : "—"}</div>
                <div>
                  동의 안 함 {s.consented ? s.consented.notDone.today.toLocaleString() : "—"} · 가입 취소{" "}
                  {s.gateCancel ? s.gateCancel.today.toLocaleString() : "—"}
                </div>
              </>
            }
          >
            <Delta today={s.today.newUsers} yesterday={s.yesterday.newUsers} />
          </Stat>
          {/* 고민 상담 = 타로 · 사주 두 칸(운영자 12-14 B안 — 옛 '타로톡' 한 칸) */}
          <Stat label="고민 상담 · 타로" value={s.failed.readings ? "—" : s.today.readings.tarot} split={s.failed.readings ? null : s.split?.tarot}>
            {!s.failed.readings && <Delta today={s.today.readings.tarot} yesterday={s.yesterday.readings.tarot} />}
          </Stat>
          <Stat label="고민 상담 · 사주" value={s.failed.readings ? "—" : s.today.readings.saju} split={s.failed.readings ? null : s.split?.saju}>
            {!s.failed.readings && <Delta today={s.today.readings.saju} yesterday={s.yesterday.readings.saju} />}
          </Stat>
          <Stat label="사주 운세" value={s.failed.readings ? "—" : s.today.readings.fortune} split={s.failed.readings ? null : s.split?.fortune}>
            {!s.failed.readings && <Delta today={s.today.readings.fortune} yesterday={s.yesterday.readings.fortune} />}
          </Stat>
          <Stat
            label="별마루"
            value={s.failed.readings ? "—" : s.today.readings.byeolmaru}
            split={s.failed.readings ? null : s.split?.byeolmaru}
            sub={
              s.failed.readings ? undefined : (
                <>
                  사주 {s.today.readings.bm.report} · 타로 {s.today.readings.bm.card} · 우리 오늘 {s.today.readings.bm.pair}
                </>
              )
            }
          >
            {!s.failed.readings && <Delta today={s.today.readings.byeolmaru} yesterday={s.yesterday.readings.byeolmaru} />}
          </Stat>
          <Stat label="매출(원)" value={s.failed.revenue ? "—" : s.today.revenueWon.toLocaleString()} split={s.failed.revenue ? null : s.split?.revenue.today}>
            {!s.failed.revenue && <Delta today={s.today.revenueWon} yesterday={s.yesterday.revenueWon} />}
          </Stat>
          <Stat
            label="UV"
            value={s.failed.traffic ? "—" : s.today.uv.toLocaleString()}
            split={s.failed.traffic || D.platform.failed ? null : trafficSplit(D.platform.today, "uv")}
            sub={
              s.today.mixUv > 0 ? (
                <>
                  세션 {s.today.mixUv.toLocaleString()} 중 신규{" "}
                  {s.today.newUv.toLocaleString()} · 재방문{" "}
                  {s.today.returningUv.toLocaleString()}
                </>
              ) : undefined
            }
          >
            {!s.failed.traffic && <Delta today={s.today.uv} yesterday={s.yesterday.uv} />}
          </Stat>
          <Stat label="PV" value={s.failed.traffic ? "—" : s.today.pv.toLocaleString()} split={s.failed.traffic || D.platform.failed ? null : trafficSplit(D.platform.today, "pv")}>
            {!s.failed.traffic && <Delta today={s.today.pv} yesterday={s.yesterday.pv} />}
          </Stat>
        </div>
        {/* 아래 한 줄씩 — 친구 초대 · 별마루 구독(옛 구독 칸 5개) · 앱 받기 누른 사람(옛 앱/웹 표의 칸). 운영자 12-19 */}
        <div className="mt-3 space-y-1">
          {s.failed.referral ? (
            <LoadFailed block="친구 초대(admin_referral_summary)" />
          ) : (
            <Link href="/admin/referrals" className="block text-sm text-white/70 hover:text-white underline-offset-2 hover:underline">
              {s.referralLine}
            </Link>
          )}
          {D.subscription.failed ? (
            <LoadFailed block="별마루 구독(admin_layer2_subscription)" />
          ) : (
            <div className="text-sm text-white/70">{subscriptionLine(D.subscription.today, D.subscription.last7)}</div>
          )}
          {D.appInstall.failed ? (
            <LoadFailed block="앱 받기 누른 사람(admin_app_install_clicks)" />
          ) : (
            <div className="text-sm text-white/70">
              {dashboardInstallLine(D.appInstall.today, D.appInstall.yesterday, D.appInstall.last7)}
              <span className="text-white/35"> · 같은 브라우저에서 여러 번 눌러도 1명</span>
            </div>
          )}
          {D.appFirstOpen.failed ? (
            <LoadFailed block="앱 처음 연 기기(admin_app_first_opens)" />
          ) : (
            <div className="text-sm text-white/70">
              {dashboardFirstOpenLine(D.appFirstOpen.today, D.appFirstOpen.yesterday, D.appFirstOpen.last7)}
              <span className="text-white/35"> · 깔고 처음 연 때 기준 — 안 열면 안 셈 · 다시 깔면 새 기기 · 어디서 왔는지는 스토어 콘솔</span>
            </div>
          )}
        </div>
      </section>

      <section>
        <h2 className="text-sm text-white/60 mb-3">오늘 결제</h2>
        {D.payments.failed ? (
          <LoadFailed block="오늘 결제(payments · star_transactions)" />
        ) : (
          <PaymentsToday items={D.payments.items} totalWon={D.payments.totalWon} truncated={D.payments.truncated} />
        )}
      </section>

      <section>
        <h2 className="text-sm text-white/60 mb-3">새 설문</h2>
        {D.survey.failed ? (
          <LoadFailed block="새 설문(survey_responses · admin_seen_markers)" />
        ) : (
          <SurveyInbox count={D.survey.count} items={D.survey.items} seenUntil={D.survey.seenUntil} />
        )}
      </section>

      {/* 경보(미해결 에러·민감 알림·광고비 동기화) — 새 설문 아래(운영자 12-19 두 번째). 보여줄 게 없으면 블록이 안 그려진다 */}
      <AlertStrip
        unresolvedErrors={s.alerts.unresolvedErrors}
        unreviewedSensitive={s.alerts.unreviewedSensitive}
        alertsFailed={s.failed.alerts}
        syncAlert={D.syncAlert}
      />

      <section>
        <h2 className="text-sm text-white/60 mb-3">
          결제율 <span className="text-white/35">(신규 가입 후 48시간 안 첫 결제 · 전체 유입)</span>
        </h2>
        {D.payRate.failed ? (
          <LoadFailed block="결제율(admin_pay_rate)" />
        ) : (
          <PayRateTable today={D.payRate.today} yesterday={D.payRate.yesterday} mature7={D.payRate.mature7} />
        )}
        <h3 className="text-sm text-white/60 mt-5 mb-3">
          그 기간 실제 결제자 <span className="text-white/35">({D.periodPayers.windowLabel} 결제)</span>
        </h3>
        {D.periodPayers.failed ? (
          <LoadFailed block="실제 결제자(admin_period_payers)" />
        ) : (
          <PeriodPayersTable rows={D.periodPayers.rows} total={D.periodPayers.total} />
        )}
      </section>

      <section>
        <h2 className="text-sm text-white/60 mb-3">
          광고 소재 <span className="text-white/35">(최근 7일)</span>
          <span className="ml-2 text-[12px] text-white/35">
            {D.creatives.activeKnown ? "지금 게재 중인 광고만" : "게재 상태 미확인 — 지출 있는 소재 전부"}
          </span>
        </h2>
        {D.creatives.failed ? (
          <LoadFailed block="광고 소재(admin_funnel · ad_spend)" />
        ) : (
          <CreativeTable
            items={D.creatives.items} truncated={D.creatives.truncated}
            activeKnown={D.creatives.activeKnown} untracked={D.creatives.untracked} organic={D.creatives.organic}
          />
        )}
      </section>

      <section>
        <h2 className="text-sm text-white/60 mb-3">전체 <span className="text-white/35">(누적 · 어제까지 대비)</span></h2>
        {s.failed.revenue && <LoadFailed className="mb-3" block="매출(admin_dashboard_revenue)" />}
        {/* ⚠️ 탈퇴·누적 탈퇴율은 2층 `탈퇴 ▾` 에 있었고 12-19 대시보드에서 뺐다. 산식(탈퇴 / (현재 유저 + 탈퇴))과
            어드민 제외 비대칭 caveat 는 app/api/admin/layer2/route.ts 의 withdrawal 절에 남아 있다.
            ⚠️ 아래 누적 가입·리딩·매출은 탈퇴분만큼 **과거를 향해 줄어든다** — 탈퇴는 users DELETE
            CASCADE 라 그 유저의 결제·리딩·유입기록이 함께 사라진다. 어제보다 누적이 작아져도
            버그가 아니다(운영자 12-19 이 칸은 남김). */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <Stat
            label="신규 가입"
            value={s.all.newUsers}
            split={s.split?.signups.all}
            sub={
              <>
                {/* 신규 = 시행 뒤 가입하고 동의 완료 · 기존 회원 = 시행 전 가입하고 새 약관에 다시 동의(운영자 12-14) */}
                <div>
                  동의 완료 신규 {s.consented ? s.consented.all.new.toLocaleString() : "—"} · 기존 회원{" "}
                  {s.consented ? s.consented.all.existing.toLocaleString() : "—"}
                </div>
                <div>
                  동의 안 함 {s.consented ? s.consented.notDone.all.toLocaleString() : "—"} · 가입 취소{" "}
                  {s.gateCancel ? s.gateCancel.all.toLocaleString() : "—"}
                </div>
              </>
            }
          >
            <Delta today={s.all.newUsers} yesterday={s.all.newUsers - s.today.newUsers} label="어제까지" />
          </Stat>
          <Stat label="리딩" value={s.all.readings} split={s.split?.readingsAll}>
            <Delta today={s.all.readings} yesterday={s.all.readings - s.today.readingsAll} label="어제까지" />
          </Stat>
          <Stat label="매출(원)" value={s.failed.revenue ? "—" : s.all.revenueWon.toLocaleString()} split={s.failed.revenue ? null : s.split?.revenue.all}>
            {!s.failed.revenue && (
              <Delta today={s.all.revenueWon} yesterday={s.all.revenueWon - s.today.revenueWon} label="어제까지" />
            )}
          </Stat>
        </div>
      </section>
    </div>
  );
}
