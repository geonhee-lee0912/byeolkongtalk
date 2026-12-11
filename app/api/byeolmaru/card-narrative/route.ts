// 별마루 오늘 타로 7블록 리포트(유료) — 자격자만 luna 생성(비자격 미호출=원가0).
// P6-2(스펙 2026-09-19 §6): 자유 줄글 narrative → 7블록 CardReport(JSON 구조화 + 사주 축 위 카드 게이지).
// 카드 자체(cardId/reversed)는 이 라우트가 뽑지 않는다 — byeolmaru_daily_card 에 이미 기록된 그날 카드를 읽어 사주 위에 얹을 뿐이다.
// 🔴 파싱·검증·게이지 병합은 저장 전 한 번(§11-1-4) — 캐시 히트는 저장본을 그대로 돌려준다(응답 대칭).
// 🔴 캐시 조회는 자격과 무관하다(2026-09-26, 스펙 §4-4) — 받았던 서술은 구독이 끊겨도 계속 본다.
//    LLM 은 여전히 자격자만 부른다(원가 0 은 유지) — 늘어나는 건 비자격자의 인덱스 조회 1회뿐이다.
// 🔴 getEntitlement 를 daily-report(사주)와 달리 캐시 조회보다도 **앞**에서 부른다 — 이유는 응답
//    모양이 다르기 때문이다. daily-report 의 응답 바디는 entitled 를 안 실어(클라가 calendar
//    응답에서 이미 안다) 자격이 오직 "생성 게이트"로만 쓰이지만, 이 라우트는 캐시 히트·not_drawn·
//    cache_only 응답 **전부**가 entitled 필드를 싣고 cache_only 응답은 gauge 까지 실어야 한다
//    (그래서 프로필·사주 계산도 자격 게이트보다 앞이다). ent 를 맨 앞에서 한 번 구해 모든 이른
//    반환에 재사용하는 이유가 이것이다 — daily-report 모양("게이트를 생성 직전에")으로 "통일"
//    하려 들면 entitled 필드가 빠진 응답이 나가 클라 파싱이 깨진다.
//
// 🔴 P6-4 응답 계약 — 여섯 갈래(2026-09-26 §4-4 로 ②③ 갱신). `gauge` 는 **자격과 무관하게** 카드가
//    있으면 항상 실린다(§5-3②, 룰 100%·원가 0).
//   ① 카드 없음        : { entitled, gauge: null, report: null, reason: "not_drawn" }
//   ② 캐시 있음        : { entitled, gauge, report }                      ← 자격 무관, LLM 미호출(원가 0).
//                         받았던 글은 계속 본다(§4-4) — entitled 는 "지금" 자격일 뿐 이 응답을 가르지 않는다.
//   ③ 과거 + 캐시 없음  : { entitled, gauge, report: null, reason: "not_generated" }  ← 자격 무관, 페이월 없음
//   ④ 오늘 + 비자격     : { entitled: false, gauge }                      ← LLM 미호출 = 원가 0(유일한 페이월 자리)
//   ⑤ 오늘 + 자격 생성  : { entitled: true, gauge, report }  /  { …, report: null, reason: "generation_failed" }
//   ⑥ 생일 없음        : 404 { error: "profile_not_found" }  ← 자격 무관(사주 축이 없으면 게이지도 없다)
//  범위 밖 미래·형식 오류는 400 date_out_of_range (daily-report 와 동일).
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { requireConsent } from "@/lib/consent/require";
import { getServiceSupabase } from "@/lib/supabase";
import { getEntitlement } from "@/lib/byeolmaru/entitlement";
import { getCardOn } from "@/lib/byeolmaru/daily-card";
import { getCard } from "@/lib/tarot/cards";
import { calcSaju, calcTemporalLuck, baseDateForKst } from "@/lib/saju/calc";
import { profileRowToSajuInput } from "@/lib/saju/profile-input";
import { STEM_ELEMENT } from "@/lib/saju/pairing";
import { toDaySelf } from "@/lib/byeolmaru/calendar";
import { dayFactors, dayScore, dayGrade, axisScores } from "@/lib/byeolmaru/day-score";
import { cardGauge } from "@/lib/byeolmaru/card-gauge";
import { getCardTaste } from "@/lib/byeolmaru/static-lines";
import { kstDate } from "@/lib/admin-time";
import { reportDatePolicy } from "@/lib/byeolmaru/report-date";
import {
  buildCardReportSystem,
  CARD_REPORT_KICKOFF,
  CARD_REPORT_MODEL,
  CARD_REPORT_MAX_TOKENS,
} from "@/lib/byeolmaru/narrative-prompt";
import { CARD_REPORT_SCHEMA, parseCardReportJson, buildCardReport } from "@/lib/byeolmaru/card-report";
import { generateOnce } from "@/lib/claude";
import { getCachedCardReport, saveCardReport } from "@/lib/byeolmaru/card-narrative";
import { logError, logInfo, ctxFromRequest } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// luna 생성 — 파싱 실패(빈 응답이 아닌데 JSON 이 아님) 시 1회 재시도, 빈 응답은 재시도하지 않는다(1B).
// streamChat 자체가 내부적으로 최대 2회(MAX_ATTEMPTS) 재시도하므로 실제 최악은
// 2(파싱 재시도) × 2(streamChat 내부 재시도) = 최악 4× 업스트림 호출 — daily-report 와 같은 헤더룸.
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const { userId } = await getSession();
  if (!userId) {
    return NextResponse.json({ error: "Login required", code: "LOGIN_REQUIRED" }, { status: 401 });
  }
  const blocked = await requireConsent(userId);
  if (blocked) return blocked;

  const logCtx = { route: "/api/byeolmaru/card-narrative", userId };
  try {
    const todayKst = kstDate(new Date().toISOString());
    // ?date= 없으면 오늘. 정책은 lib/byeolmaru/report-date.ts 가 단일 원천(스펙 §4) — daily-report 와 같은 규율.
    const reportDate = req.nextUrl.searchParams.get("date") ?? todayKst;
    const policy = reportDatePolicy(reportDate, todayKst);
    if (policy === "out_of_range") {
      return NextResponse.json({ error: "date_out_of_range" }, { status: 400 });
    }

    const ent = await getEntitlement(userId);

    // 🔴 캐시 조회는 자격과 무관하다(2026-09-26, 스펙 §4-4) — 받았던 글은 구독이 만료돼도 계속
    //    본다. 소급 생성이 금지돼 있어(cache_only) "그때 받은 것"이 유일한 원본이고, 그걸 다시
    //    잠그면 이미 준 것을 뺏는 게 된다. cached.gauge 를 그대로 쓰므로 카드·프로필·사주
    //    재계산은 여전히 건너뛴다(실측 127ms) — 원가 0 은 안 깨진다(LLM 은 어느 쪽도 안 돈다).
    const cached = await getCachedCardReport(userId, reportDate);
    if (cached) return NextResponse.json({ entitled: ent.entitled, gauge: cached.gauge, report: cached });

    // report:null 은 항상 reason 을 동반한다 — not_drawn(영구·정상)과 generation_failed(일시·재시도
    // 가능)를 DailyCardBlock 이 다르게 보여줘야 한다(daily-report.ts 형제 규율과 동일).
    const drawn = await getCardOn(userId, reportDate);
    // 미래 날짜엔 행이 아예 없다 — "카드는 그날 뽑는 거야"(스펙 §4)가 이 분기로 떨어진다.
    if (!drawn) return NextResponse.json({ entitled: ent.entitled, gauge: null, report: null, reason: "not_drawn" });
    const tarotCard = getCard(drawn.cardId);
    if (!tarotCard) {
      // 카드 마스터 불일치 — 유저에겐 "안 뽑음"과 같은 뜻이지만 데이터 파손이니 조용히 지나가면 안 된다.
      await logError(new Error("daily card id not in tarot master"), {
        ...logCtx,
        extra: { stage: "card_master_mismatch", cardId: drawn.cardId },
      });
      return NextResponse.json({ entitled: ent.entitled, gauge: null, report: null, reason: "not_drawn" });
    }

    const supa = getServiceSupabase();
    const { data: selfRow, error: selfErr } = await supa
      .from("user_profiles")
      .select("birth_date, birth_time, is_lunar_input, is_leap_month, gender")
      .eq("user_id", userId)
      .eq("is_primary", true)
      .maybeSingle();
    if (selfErr) {
      await logError(selfErr, ctxFromRequest(req, logCtx));
      return NextResponse.json({ error: "internal" }, { status: 500 });
    }
    if (!selfRow?.birth_date) return NextResponse.json({ error: "profile_not_found" }, { status: 404 });

    const input = profileRowToSajuInput(selfRow);
    const saju = calcSaju(input);
    // 그날 일진만 필요(dailyLuck 30일 불필요 → includeMonth 안 켠다).
    // 🔴 대상 날짜 기준 — 과거 날 게이지는 그날 축 위에 그려져야 맞다(오늘이면 todayKst 와 같다).
    const temporal = calcTemporalLuck(baseDateForKst(reportDate), input.year);
    const todayGanji = temporal.day.stem + temporal.day.branch;
    // 그날 사주 축 — 캘린더 셀과 동일 계산(순수·₩0). 게이지의 회색 바탕이자 프롬프트 그라운딩.
    const f = dayFactors(toDaySelf(saju), {
      stem: temporal.day.stem,
      branch: temporal.day.branch,
      element: STEM_ELEMENT[temporal.day.stem],
    });
    const grade = dayGrade(dayScore(f));
    const axes = axisScores(f);
    const gauge = cardGauge(axes, tarotCard, drawn.reversed);
    // 화면에 이미 뜬 무료 taste(DailyCardBlock 과 같은 시드 = 그 날짜) — 역할분리(§6-4)용으로 프롬프트에 넣는다.
    const freeTaste = getCardTaste(drawn.cardId, drawn.reversed, reportDate);

    // 과거 + 캐시 미스 = 그때 못 받은 것 — 자격 무관하게 "안 받았어"(스펙 §4-4, 페이월 없음).
    //    캐시는 위에서 이미 봤다(그래서 여기 온 건 미스가 확정이다).
    if (policy === "cache_only") {
      return NextResponse.json({ entitled: ent.entitled, gauge, report: null, reason: "not_generated" });
    }

    // 🔴 §5-3② — 여기부터가 유일한 페이월 자리(오늘 + 캐시 미스). 게이지까지는 룰 100%(원가 0)라
    //    비자격자도 받지만, 아래로는 LLM 이 도는 구간이라 자격이 필요하다.
    if (!ent.entitled) return NextResponse.json({ entitled: false, gauge });

    // LLM 생성 실패는 전체 요청 실패가 아니라 report:null 로 흡수(형제 라우트와 동일 경계).
    try {
      // 🔴 todayKst 자리에 reportDate 를 넘겨도 프롬프트가 거짓말을 하지 않는다 — 이 경로는 **오늘만**
      //    도달한다(미래는 위에서 not_drawn, 과거는 cache_only 로 이미 빠졌다).
      const system = buildCardReportSystem({
        saju, card: tarotCard, reversed: drawn.reversed, todayGanji, todayKst: reportDate, grade, axes, gauge, freeTaste,
      });
      const gen = () =>
        generateOnce(
          system,
          [{ role: "user", content: CARD_REPORT_KICKOFF }],
          CARD_REPORT_MAX_TOKENS,
          logCtx,
          CARD_REPORT_MODEL,
          { name: "card_report", schema: CARD_REPORT_SCHEMA }
        );
      const raw = await gen();
      let ai = parseCardReportJson(raw);
      if (!ai && raw) {
        // 1차 파싱 실패(빈 응답이 아님 = 잘림/형식 이탈) → 재시도 발화 계측. "1차 실패→2차 성공"이 완전히
        // 조용해서 이 라우트가 평소 1회 호출인지 2회 호출인지 로그로 구분이 안 됐다(§9-5 원가 측정 전제).
        await logInfo("card report parse failed on first attempt — retrying", { ...logCtx, extra: { stage: "card_parse_retry" } });
        ai = parseCardReportJson(await gen());
      }
      // 빈 응답은 재시도해도 같다 — streamChat 이 이미 내부적으로 재시도한 뒤의 결과다(raw === "").
      if (!ai) {
        await logError(new Error(raw ? "card report parse failed" : "empty card report"), {
          ...logCtx,
          extra: { stage: raw ? "card_parse" : "generate_empty" },
        });
        return NextResponse.json({ entitled: true, gauge, report: null, reason: "generation_failed" });
      }
      const report = buildCardReport(ai, { cardId: drawn.cardId, reversed: drawn.reversed, gauge });
      // 저장은 best-effort — 동시 생성이면 승자를 응답(§11-1-5), 저장 실패면 내 것(다음 요청에서 재생성될 뿐).
      let served = report;
      try {
        served = await saveCardReport(userId, reportDate, report);
      } catch (e) {
        await logError(e, { ...logCtx, extra: { stage: "cache_save" } });
      }
      return NextResponse.json({ entitled: true, gauge, report: served });
    } catch (err) {
      await logError(err, { ...logCtx, extra: { stage: "generate" } });
      return NextResponse.json({ entitled: true, gauge, report: null, reason: "generation_failed" });
    }
  } catch (err) {
    // calcSaju/calcTemporalLuck 는 tyme4ts 범위 밖 입력이면 throw — calendar/route.ts 와 동일하게 잡아 남긴다.
    await logError(err, ctxFromRequest(req, logCtx));
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
