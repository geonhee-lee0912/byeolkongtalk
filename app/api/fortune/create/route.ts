// 별콩 운세 생성 — 대화 아님. 입력 → Claude 1회 → 리포트 저장 → id 반환.
// 저장: 기존 readings (emotion_tag 센티넬로 운세 종류 표시) + messages(assistant 리포트 1건).

import { NextRequest, NextResponse, after } from "next/server";
import { getSession } from "@/lib/session";
import { requireConsent } from "@/lib/consent/require";
import { getServiceSupabase } from "@/lib/supabase";
import { spendStars, chargeStars, getStarBalance } from "@/lib/stars";
import { findRecentDuplicateReading } from "@/lib/reading-dedupe";
import { findExistingFortuneReadingId } from "@/lib/fortune/existing-lookup";
import { randomUUID } from "crypto";
import { calcSaju, calcTemporalLuck, calcDaeun, daeunNowAge, canCalcSaju, baseDateForKst, type SajuInput, type SajuGender, type SajuResult } from "@/lib/saju/calc";
import { kstDate } from "@/lib/admin-time";
import {
  parseGenericReportJson,
  buildGenericReport,
  serializeGenericReport,
  isGenericFortuneType,
  needsDaeun,
  promptNeedsDaeun,
  marksDaeunNow,
} from "@/lib/fortune/generic-report";
import { parseReportCardJson, buildReportCardReport, serializeReportCardReport } from "@/lib/fortune/report-card-report";
import { parseLifeGraphJson, buildLifeGraphReport, serializeLifeGraphReport, alignDecadeAges } from "@/lib/fortune/life-graph-report";
import { profileRowToSajuInput } from "@/lib/saju/profile-input";
import {
  MAX_TOKENS_BY_FORTUNE,
  fortuneConfigByKey,
  fortuneProductKey,
  getTarotPositions,
  isFortuneOnSale,
} from "@/lib/fortune/types";
import { buildFortuneSystem, FORTUNE_KICKOFF, type TarotDrawnForPrompt } from "@/lib/fortune/prompt";
import { promptNameFor, type PromptName } from "@/lib/fortune/prompt-name";
import { getCard } from "@/lib/tarot/cards";
import {
  parseTarotReportJson,
  buildTarotReport,
  serializeTarotReport,
} from "@/lib/fortune/tarot-report";
import {
  parseDailyReportJson,
  buildDailyReport,
  serializeDailyReport,
} from "@/lib/fortune/daily-report";
import {
  parseMonthlyReportJson,
  buildMonthlyReport,
  serializeMonthlyReport,
} from "@/lib/fortune/monthly-report";
import {
  parseSajuFullReportJson,
  buildSajuFullReport,
  serializeSajuFullReport,
  isSajuYearType,
} from "@/lib/fortune/saju-full-report";
import {
  parseCompatReportJson,
  buildCompatReport,
  serializeCompatReport,
} from "@/lib/fortune/compat-report";
import { findTodaysDailyReadingId } from "@/lib/fortune/daily-lookup";
import { findThisMonthMonthlyByProfile } from "@/lib/fortune/monthly-lookup";
import { fortuneResponseFormat } from "@/lib/fortune/response-format";
import { generateOnce } from "@/lib/claude";
import { generateWithoutOddChars } from "@/lib/odd-chars";
import { fortuneModel } from "@/lib/fortune/model";
import { logError } from "@/lib/logger";
import { checkRateLimit, getClientIp, maybeSweepExpired } from "@/lib/ratelimit";
import { sendCapiEvent, capiSignalsFromRequest } from "@/lib/meta-capi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// 생성(Claude 호출)을 응답 이후 백그라운드(after)에서 진행 — 가장 긴 사주 풀이(~240s)도 끝까지 돌도록.
export const maxDuration = 300;

function isInt(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v);
}

interface ValidDrawn {
  position: number;
  label: string;
  card_id: number;
  direction: "upright" | "reversed";
}

// 클라이언트가 보낸 drawnCards를 포지션 정의에 맞춰 검증·정규화.
function validateDrawnCards(
  raw: unknown,
  positions: string[]
): ValidDrawn[] | null {
  if (!Array.isArray(raw)) return null;
  if (raw.length !== positions.length) return null;
  const seen = new Set<number>();
  const out: ValidDrawn[] = [];
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (typeof c !== "object" || c === null) return null;
    const cc = c as Record<string, unknown>;
    const cardId = cc.card_id;
    if (!isInt(cardId) || cardId < 0 || cardId > 77) return null;
    if (seen.has(cardId)) return null;
    seen.add(cardId);
    const dir = cc.direction;
    if (dir !== "upright" && dir !== "reversed") return null;
    out.push({
      position: i,
      label: positions[i],
      card_id: cardId,
      direction: dir,
    });
  }
  return out;
}

function validateSajuInput(body: unknown): SajuInput | { error: string } {
  if (!body || typeof body !== "object") return { error: "invalid_input" };
  const b = body as Record<string, unknown>;
  const { year, month, day } = b;
  if (!isInt(year) || year < 1900 || year > 2100) return { error: "invalid_year" };
  if (!isInt(month) || month < 1 || month > 12) return { error: "invalid_month" };
  if (!isInt(day) || day < 1 || day > 31) return { error: "invalid_day" };

  const hour =
    b.hour === null || b.hour === undefined
      ? null
      : isInt(b.hour) && b.hour >= 0 && b.hour <= 23
        ? b.hour
        : NaN;
  if (Number.isNaN(hour)) return { error: "invalid_hour" };

  const minute =
    b.minute === null || b.minute === undefined
      ? null
      : isInt(b.minute) && b.minute >= 0 && b.minute <= 59
        ? b.minute
        : NaN;
  if (Number.isNaN(minute)) return { error: "invalid_minute" };

  const gender = b.gender;
  if (gender !== "male" && gender !== "female" && gender !== "other")
    return { error: "invalid_gender" };

  const input: SajuInput = {
    year,
    month,
    day,
    hour,
    minute,
    isLunar: b.isLunar === true,
    isLeapMonth: b.isLeapMonth === true,
    gender: gender as SajuGender,
  };
  // 그달에 없는 음력 30·31일·없는 윤달·없는 양력 날짜는 calcSaju 가 throw 한다 — 로그 없는 500 대신 400.
  // (위에서 연·월·일·시·분 범위를 이미 걸렀으니 false 는 "그 날·그 윤달이 없다"뿐 — 범위 검사를 풀면 이 전제도 깨진다)
  if (!canCalcSaju(input)) {
    return { error: input.isLunar ? "invalid_lunar_date" : "invalid_day" };
  }
  return input;
}

export async function POST(req: NextRequest) {
  const { userId } = await getSession();
  if (!userId) {
    return NextResponse.json(
      { error: "Login required", code: "LOGIN_REQUIRED" },
      { status: 401 }
    );
  }
  const blocked = await requireConsent(userId);
  if (blocked) return blocked;

  // Rate limit: Claude API 비용 보호 — 세션 분당 10건 + IP 분당 20건
  maybeSweepExpired();
  const ip = getClientIp(req);
  const bySession = checkRateLimit({ namespace: "fortune_session", key: userId, max: 10, windowMs: 60_000 });
  const byIp = checkRateLimit({ namespace: "fortune_ip", key: ip, max: 20, windowMs: 60_000 });
  if (!bySession.ok || !byIp.ok) {
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  let body: {
    type?: unknown;
    input?: unknown;
    profileId?: unknown;
    profileA?: unknown;
    profileB?: unknown;
    drawnCards?: unknown;
    force?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  // type = 상품 꼬리표. 연도별 판 상품은 판마다 다르다(love_year_2027 등 — lib/fortune/yearly.ts).
  const type = typeof body.type === "string" ? body.type : "";
  const cfg = fortuneConfigByKey(type);
  if (!cfg || !cfg.active) {
    return NextResponse.json({ error: "invalid_type" }, { status: 400 });
  }
  // 지난해 판(1월부터)·아직 안 연 판은 못 산다 — 진열과 같은 날짜 규칙. 12월에 열어 둔 고르기 화면에서
  // 1월에 누르는 사람이 있어 따로 알려 준다(화면이 '판매 끝'으로 안내하고 지금 판으로 바꾼다).
  if (!isFortuneOnSale(cfg)) {
    return NextResponse.json({ error: "edition_ended" }, { status: 400 });
  }
  /** 판까지 가리키는 상품 키 — 별 차감 source 에 쓴다(어드민 별 내역이 판을 구분). */
  const productKey = fortuneProductKey(cfg);

  // 오늘의 운세는 하루 한 장 — 같은 날(KST) 이미 본 게 있으면 생성·과금 없이 그 리딩으로 보낸다.
  if (cfg.type === "daily") {
    const existingId = await findTodaysDailyReadingId(userId);
    if (existingId) {
      return NextResponse.json({ id: existingId, success: true, cost: 0, alreadyToday: true });
    }
  }

  // 이번달 운세는 한 달 한 장(프로필별) — 같은 달(KST) 같은 프로필로 이미 본 게 있으면 과금·생성 없이 그 리딩으로.
  // 클라 picker CTA(다시보기)의 서버측 방어 — fetch 실패/레이스/직접 POST 시 중복 과금 방지.
  if (cfg.type === "monthly" && typeof body.profileId === "string" && body.profileId.length > 0) {
    const existing = await findThisMonthMonthlyByProfile(userId);
    const existingId = existing[body.profileId];
    if (existingId) {
      return NextResponse.json({ id: existingId, success: true, cost: 0, alreadyThisMonth: true });
    }
  }

  // 타로 운세는 클라가 이미 카드를 뽑아 보낸다 — 포지션 정의에 맞춰 검증 후 키워드를 프롬프트에 주입.
  let drawnCardsToStore: ValidDrawn[] | null = null;
  let tarotCardsForPrompt: TarotDrawnForPrompt[] | null = null;
  if (cfg.base === "tarot") {
    const positions = getTarotPositions(cfg.type);
    if (!positions) {
      return NextResponse.json({ error: "invalid_type" }, { status: 400 });
    }
    const validated = validateDrawnCards(body.drawnCards, positions);
    if (!validated) {
      return NextResponse.json({ error: "invalid_cards" }, { status: 400 });
    }
    drawnCardsToStore = validated;
    const forPrompt: TarotDrawnForPrompt[] = [];
    for (const d of validated) {
      const card = getCard(d.card_id);
      if (!card) {
        return NextResponse.json({ error: "invalid_cards" }, { status: 400 });
      }
      forPrompt.push({
        position: d.label,
        cardName: card.name_kr,
        direction: d.direction,
        uprightKeywords: card.upright,
        reversedKeywords: card.reversed,
      });
    }
    tarotCardsForPrompt = forPrompt;
  }

  // 사주 기반 운세는 입력 검증 + 서버 계산 (클라 신뢰 X)
  let saju: SajuResult | undefined = undefined;
  let sajuB: SajuResult | undefined = undefined;
  let promptNames: { a: PromptName; b: PromptName } | undefined;
  let sajuInput: SajuInput | undefined;
  let usedProfileId: string | null = null;
  let usedProfileB: string | null = null;
  let sajuDataToStore: unknown = null;

  if (cfg.type === "compat" || cfg.type === "compat_social") {
    // 궁합: 두 프로필 id 만 받는다 (즉석 입력도 클라가 먼저 POST /api/profiles 로 저장 후 id 전달).
    const profileA = typeof body.profileA === "string" ? body.profileA : "";
    const profileB = typeof body.profileB === "string" ? body.profileB : "";
    if (!profileA || !profileB) {
      return NextResponse.json({ error: "profile_required" }, { status: 400 });
    }
    if (profileA === profileB) {
      return NextResponse.json({ error: "same_profile" }, { status: 400 });
    }
    const supabase = getServiceSupabase();
    const { data: rows } = await supabase
      .from("user_profiles")
      .select("id, display_name, is_primary, relation_type, birth_date, birth_time, is_lunar_input, is_leap_month, gender")
      .in("id", [profileA, profileB])
      .eq("user_id", userId);
    const rowA = rows?.find((r) => r.id === profileA);
    const rowB = rows?.find((r) => r.id === profileB);
    // birth_date는 P2부터 nullable(생일 없는 프로필 가능) — 궁합은 사주가 필수라 둘 다 있어야 진행.
    if (!rowA || !rowB || !rowA.birth_date || !rowB.birth_date) {
      return NextResponse.json({ error: "profile_not_found" }, { status: 404 });
    }

    saju = calcSaju(profileRowToSajuInput(rowA));
    sajuB = calcSaju(profileRowToSajuInput(rowB));
    const names = { a: rowA.display_name, b: rowB.display_name }; // 화면용 — AI 에는 promptNames 만
    promptNames = { a: promptNameFor(rowA), b: promptNameFor(rowB) };
    sajuDataToStore = { a: saju, b: sajuB, names, aId: profileA, bId: profileB };
    usedProfileId = profileA;
    usedProfileB = profileB;
  } else if (cfg.base === "saju") {
    if (typeof body.profileId === "string" && body.profileId.length > 0) {
      // 저장된 프로필 재사용 — 소유권 + birth 로드
      const supabase = getServiceSupabase();
      const { data: owned } = await supabase
        .from("user_profiles")
        .select(
          "birth_date, birth_time, is_lunar_input, is_leap_month, gender"
        )
        .eq("id", body.profileId)
        .eq("user_id", userId)
        .maybeSingle();
      // birth_date는 P2부터 nullable(생일 없는 프로필 가능) — 사주 기반 운세는 생일 필수.
      if (!owned || !owned.birth_date) {
        return NextResponse.json({ error: "profile_not_found" }, { status: 404 });
      }
      sajuInput = profileRowToSajuInput(owned);
      usedProfileId = body.profileId;
    } else {
      const validated = validateSajuInput(body.input);
      if ("error" in validated) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }
      sajuInput = validated;
    }
    saju = calcSaju(sajuInput);
    // 오늘/이번 달 들어온 두 글자(일진·월건) — daily/monthly 리포트에서 기운 설명에 사용
    // good_days 는 향후 30일 일진(dailyLuck) 도 채워서 프롬프트에 날짜 목록을 주입한다.
    // 서버 TZ 가 UTC 라 그대로 넘기면 KST 0~9시에 어제로 계산된다 — KST 날짜로 재구성해 넘긴다.
    const todayKst = kstDate(new Date().toISOString());
    if (cfg.type === "daily" || cfg.type === "monthly") {
      saju.temporal = calcTemporalLuck(baseDateForKst(todayKst), sajuInput.year);
    } else if (cfg.type === "good_days") {
      saju.temporal = calcTemporalLuck(baseDateForKst(todayKst), sajuInput.year, { includeMonth: true });
    }
    // 평생사주(life_full)는 대운 10년 흐름을 결과 화면(대운 표)에서 쓰므로 saju_data 에 함께 저장.
    if (needsDaeun(cfg.type)) {
      saju.daeun = calcDaeun(sajuInput, 9);
    }
    sajuDataToStore = saju;
  }

  // 무료 한도 운세(오늘의 운세): 계정당 평생 누적 무료 횟수 소진 후 paidCost 과금
  let effectiveCost = cfg.cost;
  if (cfg.freeLimit && cfg.paidCost !== undefined) {
    const { count } = await getServiceSupabase()
      .from("readings")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("emotion_tag", cfg.emotionTag)
      .eq("stars_spent", 0);
    if ((count ?? 0) >= cfg.freeLimit) effectiveCost = cfg.paidCost;
  }

  // 이미 본 동일 상품(같은 사주·프로필) → 재과금·재생성 없이 기존 리딩으로.
  // force:true(사용자가 '새로 뽑기' 선택) 면 우회. daily/monthly/tarot 는 대상 아님(성격 다름).
  if (body.force !== true && cfg.base !== "tarot" && cfg.type !== "daily" && cfg.type !== "monthly") {
    const sig =
      cfg.type === "compat" || cfg.type === "compat_social"
        ? usedProfileId && usedProfileB
          ? { emotionTag: cfg.emotionTag, compatPair: { aId: usedProfileId, bId: usedProfileB } }
          : null
        : usedProfileId
          ? { emotionTag: cfg.emotionTag, profileId: usedProfileId }
          : null;
    if (sig) {
      const existingId = await findExistingFortuneReadingId(userId, sig);
      if (existingId) {
        return NextResponse.json({ id: existingId, success: true, cost: 0, alreadyOwned: true });
      }
    }
  }

  // 중복 생성 방어 — 더블클릭·재시도로 인한 동일 운세 재생성 차단(별 중복 차감 방지).
  // daily/monthly 는 위에서 이미 단건 처리됨. 나머지(saju_full·compat·tarot)를 여기서 커버.
  {
    const dup = await findRecentDuplicateReading(
      userId,
      {
        emotionTag: cfg.emotionTag,
        question: cfg.label,
        profileId: usedProfileId,
        drawnCards: drawnCardsToStore,
      },
      "/api/fortune/create"
    );
    if (dup) {
      return NextResponse.json({
        id: dup.id,
        success: true,
        cost: dup.starsSpent,
        balance: await getStarBalance(userId),
        duplicate: true,
      });
    }
  }

  // 즉시 차감 — 확인을 누른 시점에 별을 먼저 뺀다(고민톡과 동일 감각).
  // 생성·저장이 실패하면 차감했던 별을 자동 환불한다(refundOnFailure).
  let spentBalance: number | undefined;
  if (effectiveCost > 0) {
    const spend = await spendStars(userId, effectiveCost, { source: `fortune_${productKey}` });
    if (!spend.success) {
      return NextResponse.json(
        { error: "Insufficient stars", code: "INSUFFICIENT_STARS", reason: spend.reason, balance: spend.balance, required: effectiveCost },
        { status: 402 }
      );
    }
    spentBalance = spend.balance;
  }

  const refundOnFailure = async () => {
    if (effectiveCost > 0) {
      await chargeStars(userId, effectiveCost, `refund_${randomUUID()}`, `fortune_refund_${productKey}`);
    }
  };

  const systemInput =
    cfg.type === "compat" || cfg.type === "compat_social"
      ? { saju, sajuB, names: promptNames }
      : cfg.base === "tarot"
        ? { tarotCards: tarotCardsForPrompt! }
        : promptNeedsDaeun(cfg.type) && sajuInput
          ? {
              saju,
              daeun: calcDaeun(sajuInput, 9),
              // 평생사주·결혼운만 '← 지금 이 구간' — KST 올해로 대운과 같은 셈(세는나이)
              daeunNowAge: marksDaeunNow(cfg.type)
                ? daeunNowAge(sajuInput, Number(kstDate(new Date().toISOString()).slice(0, 4)))
                : undefined,
            }
          : { saju, year: cfg.year };

  const supabase = getServiceSupabase();

  // 빈 리딩(assistant 메시지 없음)을 먼저 만들고 id 를 즉시 돌려준다.
  // 실제 Claude 생성·메시지 저장은 응답 이후 백그라운드(after)에서 진행 —
  // 클라가 이탈/새로고침해도 요청 abort 와 분리돼 끝까지 완료된다(리포트 유실·차감 누락 버그 방지).
  // "assistant 메시지가 아직 없는 리딩" = 생성 중 상태 (DB 로 판단).
  const { data: reading, error: rErr } = await supabase
    .from("readings")
    .insert({
      user_id: userId,
      profile_id: usedProfileId,
      question: cfg.label,
      saju_data: sajuDataToStore,
      consultation_type: cfg.base,
      emotion_tag: cfg.emotionTag,
      stars_spent: effectiveCost,
      has_sensitive: false,
      drawn_cards: drawnCardsToStore,
    })
    .select("id")
    .single();

  if (rErr || !reading) {
    await refundOnFailure();
    await logError(rErr ?? new Error("reading insert null"), {
      route: "/api/fortune/create",
      userId,
      extra: { stage: "reading_insert", type },
    });
    return NextResponse.json({ error: rErr?.message ?? "reading_insert_failed", refunded: effectiveCost > 0 }, { status: 500 });
  }

  const readingId = reading.id as string;
  // CAPI 매칭 신호는 원 요청에서 미리 캡처 — after() 백그라운드에서 사용
  const capiSignals = capiSignalsFromRequest(req);

  // 생성 실패 시: 빈 리딩 삭제 + 환불. (result/목록은 "메시지 없음→생성 중", "리딩 없음→실패"로 판단)
  // 리딩이 사라지므로 환불 사실을 fortune_refund_notices 에 남긴다 — /fortune 상단 카드로 노출.
  const failGeneration = async (err: unknown, stage: string, extra?: Record<string, unknown>) => {
    await supabase.from("readings").delete().eq("id", readingId);
    await refundOnFailure();
    if (effectiveCost > 0) {
      await supabase.from("fortune_refund_notices").insert({
        user_id: userId,
        emotion_tag: cfg.emotionTag,
        refunded_stars: effectiveCost,
      });
    }
    await logError(err, { route: "/api/fortune/create", userId, extra: { stage, type, ...extra } });
  };

  after(async () => {
    // 깨진 글자(lib/odd-chars.ts) — 프롬프트에 든 이름·한자는 정상으로 본다
    const fortuneKnown = (s: Parameters<typeof generateOnce>[0]) => (typeof s === "string" ? s : s.staticPart + s.dynamicPart);
    // 빈 완료(streamChat)·max_tokens 절단 경고에 route/유저/리딩 컨텍스트 주입 — "(route: 없음)" 방지
    const fortuneLogCtx = { route: "/api/fortune/create", userId, extra: { type, readingId } };
    // Claude 1회 호출 → 리포트
    let report: string;
    try {
      const system = buildFortuneSystem(cfg.type, systemInput);
      report = await generateWithoutOddChars(() => generateOnce(system, [{ role: "user", content: FORTUNE_KICKOFF }], MAX_TOKENS_BY_FORTUNE[cfg.type], fortuneLogCtx, fortuneModel(cfg.type), fortuneResponseFormat(cfg.type)), fortuneKnown(system));
    } catch (err) {
      await failGeneration(err, "generate");
      return;
    }
    if (!report || report.length < 20) {
      await failGeneration(new Error("empty_report"), "empty_report");
      return;
    }

    // daily 는 구조화 JSON — 파싱·검증 후 일진(결정론적) 병합본을 저장한다.
    // 파싱 실패 시 1회 재생성, 그래도 실패면 생성 실패 처리(깨진 템플릿 저장 금지).
    let storedContent = report;
    if (cfg.type === "daily") {
      let ai = parseDailyReportJson(report);
      if (!ai) {
        try {
          const system = buildFortuneSystem(cfg.type, { saju });
          const retry = await generateWithoutOddChars(() => generateOnce(system, [{ role: "user", content: FORTUNE_KICKOFF }], MAX_TOKENS_BY_FORTUNE[cfg.type], fortuneLogCtx, fortuneModel(cfg.type), fortuneResponseFormat(cfg.type)), fortuneKnown(system));
          ai = parseDailyReportJson(retry);
        } catch (err) {
          await logError(err, { route: "/api/fortune/create", userId, extra: { type, stage: "daily_retry" } });
        }
      }
      if (!ai || !saju?.temporal) {
        await failGeneration(new Error("daily report parse failed"), "daily_parse", {
          rawLen: report.length,
          rawHead: report.slice(0, 2000),
          rawTail: report.slice(-400),
          hasTemporal: !!saju?.temporal,
        });
        return;
      }
      storedContent = serializeDailyReport(buildDailyReport(ai, saju.temporal));
    } else if (cfg.type === "monthly") {
      let ai = parseMonthlyReportJson(report);
      let retryRaw: string | undefined;
      if (!ai) {
        try {
          const system = buildFortuneSystem(cfg.type, { saju });
          retryRaw = await generateWithoutOddChars(() => generateOnce(system, [{ role: "user", content: FORTUNE_KICKOFF }], MAX_TOKENS_BY_FORTUNE[cfg.type], fortuneLogCtx, fortuneModel(cfg.type), fortuneResponseFormat(cfg.type)), fortuneKnown(system));
          ai = parseMonthlyReportJson(retryRaw);
        } catch (err) {
          await logError(err, { route: "/api/fortune/create", userId, extra: { type, stage: "monthly_retry" } });
        }
      }
      if (!ai || !saju?.temporal) {
        // 파싱 실패 원인 진단용 — 원문 앞/꼬리(구조·필드 누락·절단 여부가 드러남) + 길이 + temporal 유무.
        await failGeneration(new Error("monthly report parse failed"), "monthly_parse", {
          rawLen: report.length,
          rawHead: report.slice(0, 2000),
          rawTail: report.slice(-400),
          retryRawHead: retryRaw?.slice(0, 2000),
          retryRawTail: retryRaw?.slice(-400),
          hasTemporal: !!saju?.temporal,
        });
        return;
      }
      storedContent = serializeMonthlyReport(buildMonthlyReport(ai, saju.temporal));
    } else if (isSajuYearType(cfg.type)) {
      let ai = parseSajuFullReportJson(report);
      let retryRaw: string | undefined;
      if (!ai) {
        try {
          const system = buildFortuneSystem(cfg.type, { saju, year: cfg.year });
          retryRaw = await generateWithoutOddChars(() => generateOnce(system, [{ role: "user", content: FORTUNE_KICKOFF }], MAX_TOKENS_BY_FORTUNE[cfg.type], fortuneLogCtx, fortuneModel(cfg.type), fortuneResponseFormat(cfg.type)), fortuneKnown(system));
          ai = parseSajuFullReportJson(retryRaw);
        } catch (err) {
          await logError(err, { route: "/api/fortune/create", userId, extra: { type, stage: "saju_full_retry" } });
        }
      }
      if (!ai) {
        await failGeneration(new Error("saju_full report parse failed"), "saju_full_parse", {
          rawLen: report.length,
          rawHead: report.slice(0, 2000),
          rawTail: report.slice(-400),
          retryRawHead: retryRaw?.slice(0, 2000),
          retryRawTail: retryRaw?.slice(-400),
        });
        return;
      }
      storedContent = serializeSajuFullReport(buildSajuFullReport(ai, cfg.type, cfg.year));
    } else if (cfg.type === "compat" || cfg.type === "compat_social") {
      let ai = parseCompatReportJson(report);
      let retryRaw: string | undefined;
      if (!ai) {
        try {
          const system = buildFortuneSystem(cfg.type, systemInput);
          retryRaw = await generateWithoutOddChars(() => generateOnce(system, [{ role: "user", content: FORTUNE_KICKOFF }], MAX_TOKENS_BY_FORTUNE[cfg.type], fortuneLogCtx, fortuneModel(cfg.type), fortuneResponseFormat(cfg.type)), fortuneKnown(system));
          ai = parseCompatReportJson(retryRaw);
        } catch (err) {
          await logError(err, { route: "/api/fortune/create", userId, extra: { type, stage: "compat_retry" } });
        }
      }
      if (!ai) {
        await failGeneration(new Error("compat report parse failed"), "compat_parse", {
          rawLen: report.length,
          rawHead: report.slice(0, 2000),
          rawTail: report.slice(-400),
          retryRawHead: retryRaw?.slice(0, 2000),
          retryRawTail: retryRaw?.slice(-400),
        });
        return;
      }
      storedContent = serializeCompatReport(buildCompatReport(ai));
    } else if (isGenericFortuneType(cfg.type)) {
      // 신규 15종 — 공용 섹션 엔진
      let ai = parseGenericReportJson(report);
      let retryRaw: string | undefined;
      if (!ai) {
        try {
          const system = buildFortuneSystem(cfg.type, systemInput);
          retryRaw = await generateWithoutOddChars(() => generateOnce(system, [{ role: "user", content: FORTUNE_KICKOFF }], MAX_TOKENS_BY_FORTUNE[cfg.type], fortuneLogCtx, fortuneModel(cfg.type), fortuneResponseFormat(cfg.type)), fortuneKnown(system));
          ai = parseGenericReportJson(retryRaw);
        } catch (err) {
          await logError(err, { route: "/api/fortune/create", userId, extra: { type, stage: "generic_retry" } });
        }
      }
      if (!ai) {
        await failGeneration(new Error("generic report parse failed"), "generic_parse", {
          rawLen: report.length,
          rawHead: report.slice(0, 2000),
          rawTail: report.slice(-400),
          retryRawHead: retryRaw?.slice(0, 2000),
          retryRawTail: retryRaw?.slice(-400),
        });
        return;
      }
      storedContent = serializeGenericReport(buildGenericReport(ai));
    } else if (cfg.type === "saju_report_card") {
      let ai = parseReportCardJson(report);
      let retryRaw: string | undefined;
      if (!ai) {
        try {
          const system = buildFortuneSystem(cfg.type, systemInput);
          retryRaw = await generateWithoutOddChars(() => generateOnce(system, [{ role: "user", content: FORTUNE_KICKOFF }], MAX_TOKENS_BY_FORTUNE[cfg.type], fortuneLogCtx, fortuneModel(cfg.type), fortuneResponseFormat(cfg.type)), fortuneKnown(system));
          ai = parseReportCardJson(retryRaw);
        } catch (err) {
          await logError(err, { route: "/api/fortune/create", userId, extra: { type, stage: "report_card_retry" } });
        }
      }
      if (!ai) {
        await failGeneration(new Error("report_card parse failed"), "report_card_parse", {
          rawLen: report.length, rawHead: report.slice(0, 2000), rawTail: report.slice(-400), retryRawHead: retryRaw?.slice(0, 2000),
        });
        return;
      }
      storedContent = serializeReportCardReport(buildReportCardReport(ai));
    } else if (cfg.type === "life_graph") {
      let ai = parseLifeGraphJson(report);
      let retryRaw: string | undefined;
      if (!ai) {
        try {
          const system = buildFortuneSystem(cfg.type, systemInput);
          retryRaw = await generateWithoutOddChars(() => generateOnce(system, [{ role: "user", content: FORTUNE_KICKOFF }], MAX_TOKENS_BY_FORTUNE[cfg.type], fortuneLogCtx, fortuneModel(cfg.type), fortuneResponseFormat(cfg.type)), fortuneKnown(system));
          ai = parseLifeGraphJson(retryRaw);
        } catch (err) {
          await logError(err, { route: "/api/fortune/create", userId, extra: { type, stage: "life_graph_retry" } });
        }
      }
      if (!ai) {
        await failGeneration(new Error("life_graph parse failed"), "life_graph_parse", {
          rawLen: report.length, rawHead: report.slice(0, 2000), rawTail: report.slice(-400), retryRawHead: retryRaw?.slice(0, 2000),
        });
        return;
      }
      // 10년 구간 이름표는 AI 가 아니라 대운 표에서(이름표를 틀리게 적은 실물이 있었다 — alignDecadeAges 주석)
      storedContent = serializeLifeGraphReport(buildLifeGraphReport({ ...ai, decades: alignDecadeAges(ai.decades, saju?.daeun) }));
    } else if (cfg.base === "tarot") {
      let ai = parseTarotReportJson(report);
      if (!ai) {
        try {
          const system = buildFortuneSystem(cfg.type, systemInput);
          const retry = await generateWithoutOddChars(() => generateOnce(system, [{ role: "user", content: FORTUNE_KICKOFF }], MAX_TOKENS_BY_FORTUNE[cfg.type], fortuneLogCtx, fortuneModel(cfg.type), fortuneResponseFormat(cfg.type)), fortuneKnown(system));
          ai = parseTarotReportJson(retry);
        } catch (err) {
          await logError(err, { route: "/api/fortune/create", userId, extra: { type, stage: "tarot_retry" } });
        }
      }
      if (!ai) {
        // 파싱 실패 원인 진단용 — 원문 앞/꼬리(구조·필드 누락·절단 여부가 드러남) + 길이.
        await failGeneration(new Error("tarot report parse failed"), "tarot_parse", {
          rawLen: report.length,
          rawHead: report.slice(0, 2000),
          rawTail: report.slice(-400),
        });
        return;
      }
      storedContent = serializeTarotReport(buildTarotReport(ai));
    }

    const { error: mErr } = await supabase
      .from("messages")
      .insert([{ reading_id: readingId, role: "assistant", content: storedContent }]);
    if (mErr) {
      await failGeneration(mErr, "message_insert");
      return;
    }

    // Meta CAPI 체험완료 — 이 유저의 첫 리딩이면 StartTrial. eventId=trial:{userId} 로 dedup.
    const { count: doneCount } = await supabase
      .from("readings")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    if ((doneCount ?? 0) <= 1) {
      void sendCapiEvent({
        eventName: "StartTrial",
        userId,
        eventId: `trial:${userId}`,
        ...capiSignals,
      });
    }
  });

  return NextResponse.json({ id: readingId, success: true, cost: effectiveCost, balance: spentBalance });
}
