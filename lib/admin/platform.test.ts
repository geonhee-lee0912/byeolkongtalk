import { test } from "node:test";
import assert from "node:assert/strict";
import { platformCounts, platformDailyRows, platformDailyResult, periodPayerLines, payersWindowLabel, PAYER_SEGMENTS, dashboardSplits, paymentChannel, trafficSplit, appInstallClicks, appInstallSlotLine, dashboardInstallLine, appFirstOpens, dashboardFirstOpenLine } from "./platform.ts";

test("platformCounts 문자열 숫자 변환·빈 행 0", () => {
  const c = platformCounts({ uv_app: "3", won_toss: "4900" });
  assert.equal(c.uvApp, 3);
  assert.equal(c.wonToss, 4900);
  assert.equal(c.uvWeb, 0);
  assert.equal(platformCounts(undefined).payApple, 0);
});

test("platformDailyRows 빈 날 채움 — dates 순서대로, 없는 날은 0", () => {
  const rows = platformDailyRows(
    [{ d: "2026-11-02", uv_app: 2, signups_web: "5" }],
    ["2026-11-01", "2026-11-02"],
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].date, "2026-11-01");
  assert.equal(rows[0].uvApp, 0);
  assert.equal(rows[0].signupsWeb, 0);
  assert.equal(rows[1].uvApp, 2);
  assert.equal(rows[1].signupsWeb, 5);
});

test("periodPayerLines 순서 고정·누락 분류 0", () => {
  const { rows } = periodPayerLines([{ segment: "repeat", people: "2", payments: "3", won: "9800" }]);
  assert.deepEqual(rows.map((r) => r.segment), PAYER_SEGMENTS.map(([s]) => s));
  const first = rows.find((r) => r.segment === "new_48h")!;
  assert.equal(first.people, 0);
  assert.equal(first.payments, 0);
  const repeat = rows.find((r) => r.segment === "repeat")!;
  assert.deepEqual([repeat.people, repeat.payments, repeat.won], [2, 3, 9800]);
});

test("periodPayerLines 탈퇴는 사람 합계 제외 — 건·금액은 포함", () => {
  const { rows, total } = periodPayerLines([
    { segment: "new_48h", people: 4, payments: 5, won: 10000 },
    { segment: "withdrawn", people: null, payments: 2, won: 8700 },
  ]);
  assert.equal(rows.find((r) => r.segment === "withdrawn")!.people, null);
  assert.deepEqual(total, { people: 4, payments: 7, won: 18700 });
});

test("periodPayerLines 모르는 분류 무시 — 프로토타입 키 포함", () => {
  const { rows, total } = periodPayerLines([
    { segment: "weird", people: 9, payments: 9, won: 9 },
    { segment: "constructor", people: 9, payments: 9, won: 9 },
  ]);
  assert.equal(rows.length, PAYER_SEGMENTS.length);
  assert.deepEqual(total, { people: 0, payments: 0, won: 0 });
});

test("platformDailyResult RPC 실패는 표만 실패 — rows 빈 배열 + failed", () => {
  const r = platformDailyResult({ data: null, error: { message: "function does not exist" } }, ["2026-11-01"]);
  assert.equal(r.failed, true);
  assert.deepEqual(r.rows, []);
  const ok = platformDailyResult({ data: [{ d: "2026-11-01", uv_app: 1 }], error: null }, ["2026-11-01"]);
  assert.equal(ok.failed, false);
  assert.equal(ok.rows[0].uvApp, 1);
});

test("payersWindowLabel — 결제율 성숙 7일과 같은 날짜(오늘-8 ~ 오늘-2), 월 경계", () => {
  assert.equal(payersWindowLabel("2026-11-28"), "11-20 ~ 11-26");
  assert.equal(payersWindowLabel("2026-12-03"), "11-25 ~ 12-01");
});

test("dashboardSplits — (metric,win) 로 찾고 없으면 0, BIGINT 문자열 변환", () => {
  const s = dashboardSplits([
    { metric: "tarot", win: "today", web: "30", app: "7" },
    { metric: "revenue", win: "all", web: 1000, app: 0 },
  ]);
  assert.deepEqual(s.get("tarot", "today"), { web: 30, app: 7 });
  assert.deepEqual(s.get("revenue", "all"), { web: 1000, app: 0 });
  assert.deepEqual(s.get("signups", "today"), { web: 0, app: 0 });
  assert.deepEqual(s.get("constructor", "today"), { web: 0, app: 0 });
});

test("dashboardSplits.sum — 별마루 3종 합", () => {
  const s = dashboardSplits([
    { metric: "bm_report", win: "today", web: 2, app: 1 },
    { metric: "bm_card", win: "today", web: 3, app: 0 },
  ]);
  assert.deepEqual(s.sum(["bm_report", "bm_card", "bm_pair"], "today"), { web: 5, app: 1 });
});

test("paymentChannel — 애플·구글은 앱, 그 외(토스·모르는 값·null)는 웹", () => {
  assert.equal(paymentChannel("apple"), "앱(애플)");
  assert.equal(paymentChannel("google"), "앱(구글)");
  assert.equal(paymentChannel("tosspayments"), "웹");
  assert.equal(paymentChannel(null), "웹");
});

// 대시보드 '오늘' 칸 iOS·안드 나누기(20261214050000) — withOs 를 켠 칸만 os 를 싣는다
test("dashboardSplits withOs — ios·android 를 싣고, 끈 칸(누적·구독)은 옛 모양 그대로", () => {
  const s = dashboardSplits([
    { metric: "tarot", win: "today", web: "30", app: "7", ios: "4", android: "2" },
    { metric: "signups", win: "all", web: 900, app: 3, ios: 1, android: 0 },
  ]);
  assert.deepEqual(s.get("tarot", "today", true), { web: 30, app: 7, os: { ios: 4, android: 2 } });
  assert.deepEqual(s.get("signups", "all"), { web: 900, app: 3 });
  // 옛 RPC(ios·android 열 없음)·없는 조합은 0
  assert.deepEqual(s.get("saju", "today", true), { web: 0, app: 0, os: { ios: 0, android: 0 } });
  assert.deepEqual(dashboardSplits([{ metric: "tarot", win: "today", web: 1, app: 2 }]).get("tarot", "today", true),
    { web: 1, app: 2, os: { ios: 0, android: 0 } });
});

test("dashboardSplits.sum withOs — 별마루 3종 OS 까지 합", () => {
  const s = dashboardSplits([
    { metric: "bm_report", win: "today", web: 2, app: 3, ios: 1, android: 1 },
    { metric: "bm_card", win: "today", web: 3, app: 1, ios: 0, android: 1 },
  ]);
  assert.deepEqual(s.sum(["bm_report", "bm_card", "bm_pair"], "today", true), { web: 5, app: 4, os: { ios: 1, android: 2 } });
  assert.deepEqual(s.sum(["bm_report", "bm_card"], "today"), { web: 5, app: 4 });
});

test("trafficSplit — UV·PV 를 OS 까지, 새 열 없으면 0", () => {
  const c = platformCounts({ uv_app: 5, uv_web: 100, pv_app: 20, pv_web: 900, uv_ios: 3, uv_android: 1, pv_ios: 12, pv_android: 6 });
  assert.deepEqual(trafficSplit(c, "uv"), { web: 100, app: 5, os: { ios: 3, android: 1 } });
  assert.deepEqual(trafficSplit(c, "pv"), { web: 900, app: 20, os: { ios: 12, android: 6 } });
  assert.deepEqual(trafficSplit(platformCounts({ uv_app: 2, uv_web: 9 }), "uv"), { web: 9, app: 2, os: { ios: 0, android: 0 } });
});

test("appInstallClicks — 문자열 BIGINT·빈 행", () => {
  assert.deepEqual(appInstallClicks({ ios: "3", android: 1, total: "4", web_home: "2", web_tarot_result: 1, web_fortune_result: null }),
    { ios: 3, android: 1, total: 4, home: 2, tarot: 1, fortune: 0 });
  assert.deepEqual(appInstallClicks(undefined), { ios: 0, android: 0, total: 0, home: 0, tarot: 0, fortune: 0 });
});

test("appInstallSlotLine — 자리별 한 줄", () => {
  assert.equal(appInstallSlotLine({ ios: 0, android: 0, total: 6, home: 3, tarot: 2, fortune: 1 }),
    "앱 받기 누른 사람 — 자리별(최근 7일): 홈 띠 3명 · 타로 결과 2명 · 운세 결과 1명 · 같은 브라우저에서 여러 번 눌러도 1명(다른 브라우저면 따로)");
});

test("dashboardInstallLine — '오늘' 아래 한 줄(옛 앱/웹 표의 앱 받기 칸)", () => {
  const z = { ios: 0, android: 0, total: 0, home: 0, tarot: 0, fortune: 0 };
  assert.equal(
    dashboardInstallLine({ ...z, ios: 2, android: 1, total: 3 }, { ...z, total: 4 }, { ios: 5, android: 2, total: 9, home: 4, tarot: 3, fortune: 1 }),
    "앱 받기 누른 사람 — 오늘 3(아이폰 2 · 안드 1) · 어제 4 · 7일 9 · 7일 자리별 홈 띠 4 · 타로 결과 3 · 운세 결과 1",
  );
});

test("appFirstOpens — RPC 한 행 → 숫자, 빈 행·문자열도 0/숫자", () => {
  assert.deepEqual(appFirstOpens({ ios: "2", android: 1, total: "4" }), { ios: 2, android: 1, total: 4 });
  assert.deepEqual(appFirstOpens(undefined), { ios: 0, android: 0, total: 0 });
});

test("dashboardFirstOpenLine — '앱 받기' 줄 아래, 오늘·7일은 기종별(기종 모름은 합계에만)", () => {
  assert.equal(
    dashboardFirstOpenLine({ ios: 1, android: 0, total: 1 }, { ios: 3, android: 0, total: 3 }, { ios: 6, android: 0, total: 9 }),
    "앱 처음 연 기기 — 오늘 1(아이폰 1 · 안드 0) · 어제 3 · 7일 9(아이폰 6 · 안드 0)",
  );
});
