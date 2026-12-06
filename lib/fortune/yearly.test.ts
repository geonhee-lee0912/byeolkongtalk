// 연도별 판 상품 — 운영자 규칙 3개(12-06)를 날짜를 바꿔 넣어 증명한다.
//  ① 12월이 되면 다음 해 판이 같이 보인다  ② 1월이 되면 지난해 판이 없어진다  ③ 이름에 '올해' 대신 연도
// 기준 시각 = 한국 시간 자정(UTC+9). 12-01 00:00 KST = 11-30 15:00 UTC.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  editionKey,
  laterEditionKeysThrough,
  onSaleYears,
  parseEditionKey,
  yearGanji,
} from "./yearly.ts";
import {
  FORTUNE_CONFIG,
  allFortuneKeys,
  currentFortuneConfig,
  fortuneBuyHref,
  fortuneConfigByKey,
  fortuneConfigFromTag,
  fortuneListAt,
  fortuneProductKey,
  fortuneReadingTitle,
  fortuneTypeFromTag,
  isFortuneOnSale,
  resolveFortuneProductPage,
} from "./types.ts";
import { buildFortuneSystem, SECTION_GUIDE, yearlyGuide } from "./prompt.ts";
import { buildSajuFullReport, type SajuFullReportAI } from "./saju-full-report.ts";
import { landingViewFor } from "./landing-view.ts";
import { fortuneArtKey, fortuneHeroSrc } from "./hero.ts";
import { indexableFortunePaths } from "../seo/indexable.ts";

const kst = (iso: string) => new Date(`${iso}+09:00`);
const NOV_LAST = kst("2026-11-30T23:59:59");
const DEC_FIRST = kst("2026-12-01T00:00:00");
const DEC_LAST = kst("2026-12-31T23:59:59");
const JAN_FIRST = kst("2027-01-01T00:00:00");
const DEC_2027 = kst("2027-12-01T00:00:00");
const JAN_2028 = kst("2028-01-01T00:00:00");

const labelsOf = (now: Date, type: string) =>
  fortuneListAt(now).filter((f) => f.type === type || (type === "saju_full" && f.type === "saju_2027")).map((f) => f.label);

test("파는 판 — 11월 말 하나, 12월 1일 0시부터 다음 해 판이 앞, 1월 1일 0시에 지난해 판 빠짐", () => {
  assert.deepEqual(onSaleYears(NOV_LAST), [2026]);
  assert.deepEqual(onSaleYears(DEC_FIRST), [2027, 2026]);
  assert.deepEqual(onSaleYears(DEC_LAST), [2027, 2026]);
  assert.deepEqual(onSaleYears(JAN_FIRST), [2027]);
  assert.deepEqual(onSaleYears(DEC_2027), [2028, 2027]);
  assert.deepEqual(onSaleYears(JAN_2028), [2028]);
});

test("기준은 한국 시간 — UTC 로는 아직 11월이어도 한국이 12월이면 다음 해 판", () => {
  // 2026-11-30 15:30 UTC = 12-01 00:30 KST
  assert.deepEqual(onSaleYears(new Date("2026-11-30T15:30:00Z")), [2027, 2026]);
  // 2026-12-31 15:30 UTC = 2027-01-01 00:30 KST
  assert.deepEqual(onSaleYears(new Date("2026-12-31T15:30:00Z")), [2027]);
});

test("① 11월 진열 — 연애·재물·이직·사주 분석 각 한 판(2026)", () => {
  assert.deepEqual(labelsOf(NOV_LAST, "love_year"), ["2026년 나의 연애 흐름"]);
  assert.deepEqual(labelsOf(NOV_LAST, "wealth_year"), ["2026년 재물 흐름"]);
  assert.deepEqual(labelsOf(NOV_LAST, "career_timing"), ["2026년 취업·이직 타이밍"]);
  assert.deepEqual(labelsOf(NOV_LAST, "saju_full"), ["2026년 사주 분석"]);
});

test("① 12월 진열 — 다음 해 판이 미리 생기고 앞에 선다", () => {
  for (const now of [DEC_FIRST, DEC_LAST]) {
    assert.deepEqual(labelsOf(now, "love_year"), ["2027년 나의 연애 흐름", "2026년 나의 연애 흐름"]);
    assert.deepEqual(labelsOf(now, "wealth_year"), ["2027년 재물 흐름", "2026년 재물 흐름"]);
    assert.deepEqual(labelsOf(now, "career_timing"), ["2027년 취업·이직 타이밍", "2026년 취업·이직 타이밍"]);
    assert.deepEqual(labelsOf(now, "saju_full"), ["2027년 사주 분석", "2026년 사주 분석"]);
  }
});

test("② 1월 진열 — 지난해 판이 없어진다(해가 몇 번 바뀌어도)", () => {
  assert.deepEqual(labelsOf(JAN_FIRST, "love_year"), ["2027년 나의 연애 흐름"]);
  assert.deepEqual(labelsOf(JAN_FIRST, "saju_full"), ["2027년 사주 분석"]);
  assert.deepEqual(labelsOf(DEC_2027, "love_year"), ["2028년 나의 연애 흐름", "2027년 나의 연애 흐름"]);
  assert.deepEqual(labelsOf(JAN_2028, "wealth_year"), ["2028년 재물 흐름"]);
  assert.deepEqual(labelsOf(JAN_2028, "saju_full"), ["2028년 사주 분석"]);
});

test("③ 이름·소개에 '올해' 대신 연도 — 진열되는 연도별 판 전부", () => {
  for (const now of [NOV_LAST, DEC_FIRST, JAN_FIRST, DEC_2027]) {
    for (const f of fortuneListAt(now).filter((x) => x.year != null)) {
      assert.ok(!f.label.includes("올해"), f.label);
      assert.ok(!f.tagline.includes("올해"), f.tagline);
      assert.ok(f.label.startsWith(`${f.year}년 `), f.label);
      assert.ok(f.tagline.startsWith(`${f.year}년 `), f.tagline);
    }
  }
});

test("판 꼬리표 — 2026판은 옛 꼬리표 그대로(이미 산 결과가 계속 열린다), 그 뒤는 연도가 붙는다", () => {
  assert.equal(editionKey("love_year", 2026), "love_year");
  assert.equal(editionKey("love_year", 2027), "love_year_2027");
  assert.equal(editionKey("saju_full", 2026), "saju_full");
  assert.equal(editionKey("saju_full", 2027), "saju_2027");
  assert.equal(editionKey("saju_full", 2028), "saju_2028");
  for (const [k, base, year] of [
    ["love_year", "love_year", 2026],
    ["career_timing_2029", "career_timing", 2029],
    ["saju_2027", "saju_full", 2027],
    ["saju_2031", "saju_full", 2031],
  ] as const) {
    assert.deepEqual(parseEditionKey(k), { base, year }, k);
    assert.equal(editionKey(base, year), k);
  }
  // 2026판에 연도 붙은 꼬리표는 없다(같은 판이 꼬리표 둘이면 '이미 산 상품' 확인이 갈린다) · 이상한 값은 판이 아니다
  for (const bad of ["love_year_2026", "saju_2026", "love_year_1999", "love_year_20277", "monthly", "saju_full_2027", ""]) {
    assert.equal(parseEditionKey(bad), null, bad);
  }
});

test("같은 상품이라도 판마다 꼬리표가 달라 지난해 결과가 새 판 구매를 막지 않는다", () => {
  const tags = fortuneListAt(DEC_FIRST).map((f) => f.emotionTag);
  assert.equal(new Set(tags).size, tags.length, "진열 꼬리표가 겹친다");
  assert.ok(tags.includes("fortune:love_year") && tags.includes("fortune:love_year_2027"));
});

test("옛 결과·새 결과 모두 판 연도가 붙은 이름으로 열린다", () => {
  assert.equal(fortuneConfigFromTag("fortune:love_year")?.label, "2026년 나의 연애 흐름");
  assert.equal(fortuneConfigFromTag("fortune:love_year_2027")?.label, "2027년 나의 연애 흐름");
  assert.equal(fortuneConfigFromTag("fortune:saju_2028")?.label, "2028년 사주 분석");
  assert.equal(fortuneTypeFromTag("fortune:love_year_2027"), "love_year");
  assert.equal(fortuneTypeFromTag("fortune:saju_2027"), "saju_2027");
  assert.equal(fortuneTypeFromTag("fortune:saju_2028"), "saju_full");
  assert.equal(fortuneTypeFromTag("fortune:love_year_2026"), null);
  // 보관함 — 옛 2026 리딩은 질문 칸에 '올해 나의 연애 흐름'이 저장돼 있다
  assert.equal(fortuneReadingTitle("fortune:love_year", "올해 나의 연애 흐름"), "2026년 나의 연애 흐름");
  assert.equal(fortuneReadingTitle("fortune:monthly", "12월 운세"), "12월 운세");
});

test("구매 — 파는 판만 산다(1월엔 지난해 판 거절, 11월엔 다음 해 판 거절)", () => {
  const y26 = fortuneConfigByKey("love_year", DEC_LAST)!;
  const y27 = fortuneConfigByKey("love_year_2027", DEC_LAST)!;
  assert.equal(isFortuneOnSale(y26, DEC_LAST), true);
  assert.equal(isFortuneOnSale(y27, DEC_LAST), true);
  assert.equal(isFortuneOnSale(y26, JAN_FIRST), false);
  assert.equal(isFortuneOnSale(y27, NOV_LAST), false);
  assert.equal(isFortuneOnSale(FORTUNE_CONFIG.monthly, JAN_FIRST), true, "연도 없는 상품은 늘 판다");
  assert.equal(fortuneProductKey(y27), "love_year_2027");
});

test("주소 — 연애·재물·이직은 주소 하나가 최신 판, 12월의 지난 판만 ?year=", () => {
  assert.equal(fortuneConfigByKey("love_year_2027", DEC_FIRST)!.href, "/fortune/love_year");
  assert.equal(fortuneConfigByKey("love_year", DEC_FIRST)!.href, "/fortune/love_year?year=2026");
  assert.equal(fortuneBuyHref(fortuneConfigByKey("love_year", DEC_FIRST)!), "/fortune/love_year/buy?year=2026");
  assert.equal(fortuneBuyHref(fortuneConfigByKey("love_year_2027", DEC_FIRST)!), "/fortune/love_year/buy");
  assert.equal(fortuneConfigByKey("love_year", NOV_LAST)!.href, "/fortune/love_year");
  // 연간 사주 분석은 판마다 주소
  assert.equal(fortuneConfigByKey("saju_2028", DEC_2027)!.href, "/fortune/saju_2028");
});

test("설명 페이지 — 주소·?year= 로 판을 고르고, 팔지 않는 판은 최신 판으로", () => {
  const page = (seg: string, year: string | undefined, now: Date) => {
    const r = resolveFortuneProductPage(seg, year, now);
    return r ? { label: r.cfg.label, moved: r.moved ?? false } : null;
  };
  assert.deepEqual(page("love_year", undefined, DEC_FIRST), { label: "2027년 나의 연애 흐름", moved: false });
  assert.deepEqual(page("love_year", "2026", DEC_FIRST), { label: "2026년 나의 연애 흐름", moved: false });
  assert.deepEqual(page("love_year", "2026", JAN_FIRST), { label: "2027년 나의 연애 흐름", moved: false });
  assert.deepEqual(page("love_year", "abcd", NOV_LAST), { label: "2026년 나의 연애 흐름", moved: false });
  assert.deepEqual(page("love_year_2027", undefined, DEC_FIRST), { label: "2027년 나의 연애 흐름", moved: true });
  // 1월의 2026 사주 분석 주소 → 2027 판으로 옮긴다
  assert.deepEqual(page("saju_full", undefined, DEC_LAST), { label: "2026년 사주 분석", moved: false });
  assert.deepEqual(page("saju_full", undefined, JAN_FIRST), { label: "2027년 사주 분석", moved: true });
  assert.deepEqual(page("saju_2027", undefined, NOV_LAST), { label: "2026년 사주 분석", moved: true });
  assert.deepEqual(page("monthly", undefined, JAN_FIRST)?.moved, false);
  assert.equal(page("no_such", undefined, JAN_FIRST), null);
});

test("같이 보기·추천 카드는 최신 판으로 간다", () => {
  assert.equal(currentFortuneConfig("love_year", JAN_FIRST).label, "2027년 나의 연애 흐름");
  assert.equal(currentFortuneConfig("saju_2027", JAN_2028).label, "2028년 사주 분석");
  assert.equal(currentFortuneConfig("monthly", JAN_FIRST), FORTUNE_CONFIG.monthly);
});

test("색인 주소 — 연애 흐름은 해가 바뀌어도 한 주소, 사주 분석은 파는 판 주소만", () => {
  const dec = indexableFortunePaths(DEC_FIRST);
  const jan = indexableFortunePaths(JAN_FIRST);
  assert.equal(dec.filter((p) => p === "/fortune/love_year").length, 1);
  assert.ok(!dec.some((p) => p.includes("?")));
  assert.ok(dec.includes("/fortune/saju_full") && dec.includes("/fortune/saju_2027"));
  assert.ok(!jan.includes("/fortune/saju_full") && jan.includes("/fortune/saju_2027"));
  assert.ok(jan.includes("/fortune/love_year"));
});

test("어드민 — 판 꼬리표도 운세로 센다(첫 판부터 지금 파는 판까지)", () => {
  assert.deepEqual(laterEditionKeysThrough(NOV_LAST), []);
  const dec = allFortuneKeys(DEC_FIRST);
  for (const k of ["love_year", "love_year_2027", "wealth_year_2027", "career_timing_2027", "saju_2027", "monthly"]) {
    assert.ok(dec.includes(k), k);
  }
  assert.equal(new Set(dec).size, dec.length, "중복");
  assert.ok(allFortuneKeys(JAN_2028).includes("saju_2028"));
});

test("간지 — 2026 병오 · 2027 정미 · 2028 무신", () => {
  assert.deepEqual(yearGanji(2026), { stem: "병", branch: "오", hanja: "丙午", ganjiKr: "병오" });
  assert.deepEqual(yearGanji(2027), { stem: "정", branch: "미", hanja: "丁未", ganjiKr: "정미" });
  assert.equal(yearGanji(2028).ganjiKr, "무신");
  assert.equal(yearGanji(1984).ganjiKr, "갑자");
});

test("지시문 — 판 연도·간지로 쓰고 지난해가 섞이지 않는다", () => {
  for (const t of ["love_year", "wealth_year", "career_timing"] as const) {
    const g27 = yearlyGuide(t, 2027)!;
    assert.ok(g27.includes("기준 연도: 2027년 (정미년 / 丁未)"), t);
    for (const bad of ["2026", "병오", "丙午"]) assert.ok(!g27.includes(bad), `${t} 2027 판에 ${bad}`);
    // 2026 판(옛 꼬리표)은 고정 지시문과 같다
    assert.equal(yearlyGuide(t, 2026), SECTION_GUIDE[t], t);
  }
  assert.ok(yearlyGuide("love_year", 2027)!.includes("**2027년 나의 연애 흐름**"));
  // 연간 사주 분석 — 2026 은 고정 지시문 그대로(sha 로 잠긴 문자열), 2028 은 무신년
  assert.equal(yearlyGuide("saju_full", 2026), SECTION_GUIDE.saju_full);
  assert.equal(yearlyGuide("saju_2027", 2027), SECTION_GUIDE.saju_2027);
  const g28 = yearlyGuide("saju_full", 2028)!;
  assert.ok(g28.includes("기준 연도: 2028년 (무신년 / 戊申)"));
  assert.ok(!g28.replaceAll("relations2026", "").includes("2026"));
  assert.equal(yearlyGuide("monthly", 2027), null);
  assert.equal(yearlyGuide("love_year", undefined), null);
});

test("buildFortuneSystem 이 판 연도의 지시문을 쓴다", () => {
  const out = buildFortuneSystem("love_year", { year: 2027 }).dynamicPart;
  assert.ok(out.includes("2027년 나의 연애 흐름"));
  assert.ok(!out.includes("병오"));
});

test("연간 사주 분석 저장본 — 판 연도의 간지가 박힌다", () => {
  const ai = {} as SajuFullReportAI;
  assert.deepEqual(buildSajuFullReport(ai, "saju_full").yearPillar, { year: 2026, stem: "병", branch: "오", hanja: "丙午" });
  assert.deepEqual(buildSajuFullReport(ai, "saju_2027").yearPillar, { year: 2027, stem: "정", branch: "미", hanja: "丁未" });
  assert.deepEqual(buildSajuFullReport(ai, "saju_full", 2028).yearPillar, { year: 2028, stem: "무", branch: "신", hanja: "戊申" });
});

test("설명 페이지 카피 — 연애 흐름은 '올해'가 판 연도로, 2028 사주 분석은 2027 카피의 연도만 바꾼다", () => {
  const v = landingViewFor(fortuneConfigByKey("love_year_2027", DEC_FIRST)!);
  assert.ok(![v.copy.hook, ...v.copy.questions, v.copy.sample ?? ""].some((s) => s.includes("올해")));
  assert.ok(v.copy.hook.includes("2027년"));
  const s28 = landingViewFor(fortuneConfigByKey("saju_2028", DEC_2027)!);
  assert.ok(s28.copy.hook.startsWith("2028년 한 해"));
  assert.ok(!JSON.stringify(s28.copy).includes("정미") && !JSON.stringify(s28.copy).includes("2027"));
  assert.ok(s28.outline.includes("2028 상반기"));
  assert.equal(s28.cardSrc, "/fortune/card/saju_2028.webp", "2028 은 제 원숭이 카드(2026 말 카드 아님)");
  // 2027 사주 분석은 전용 카피·그림 그대로
  const s27 = landingViewFor(fortuneConfigByKey("saju_2027", DEC_FIRST)!);
  assert.ok(s27.cardSrc?.includes("saju_2027"));
});

test("그림 — 연간 사주 분석은 판 연도의 띠 그림, 그림 없는 해는 다른 해 그림을 물려받지 않는다", () => {
  assert.equal(fortuneArtKey("saju_full", 2026), "saju_full"); // 말
  assert.equal(fortuneArtKey("saju_2027", 2027), "saju_2027"); // 붉은 양
  assert.equal(fortuneArtKey("saju_full", 2028), "saju_2028"); // 누런 원숭이
  assert.equal(fortuneHeroSrc(fortuneArtKey("saju_full", 2028)), "/fortune-hero-saju_2028.webp");
  assert.equal(fortuneArtKey("saju_full", 2099), null, "그림 없는 해 → 기본 그림(2026 말 아님)");
  assert.equal(fortuneHeroSrc(fortuneArtKey("saju_full", 2099)), null);
  // 연도가 없거나 다른 종류는 종류 그대로
  assert.equal(fortuneArtKey("saju_full"), "saju_full");
  assert.equal(fortuneArtKey("love_year", 2027), "love_year");
  assert.equal(fortuneArtKey(null, 2027), null);
});

test("이모지 — 2026 사주 분석의 '2️⃣6️⃣' 는 그 판에만", () => {
  const DEC27 = new Date("2027-12-01T00:00:00+09:00");
  assert.equal(fortuneConfigByKey("saju_full")!.emoji, FORTUNE_CONFIG.saju_full.emoji);
  assert.equal(fortuneConfigByKey("saju_2028", DEC27)!.emoji, "");
  assert.equal(fortuneConfigByKey("saju_2099")!.emoji, "");
});
