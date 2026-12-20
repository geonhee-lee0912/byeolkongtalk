// 대시보드(/admin) 칸 순서·뺀 칸 계약 — 운영자 12-19 결정(순서는 같은 날 한 번 더 바꿈 · docs/superpowers/specs/2026-12-19-어드민-대시보드-칸-정리-design.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../../app/admin/page.tsx", import.meta.url), "utf8");
const jsx = page.slice(page.indexOf("export default async function AdminDashboard"));

test("칸 순서 — 기여 → 오늘 → 오늘 결제 → 새 설문 → 경보 → 결제율 → 광고 소재 → 전체 누적(운영자 12-19 두 번째)", () => {
  const marks = ["<ContributionHero", ">오늘 <", ">오늘 결제<", ">새 설문<", "<AlertStrip", "결제율 <", "광고 소재 <", "전체 <"];
  const at = marks.map((m) => jsx.indexOf(m));
  at.forEach((i, k) => assert.ok(i > 0, `${marks[k]} 가 있다`));
  for (let k = 1; k < at.length; k++) assert.ok(at[k - 1] < at[k], `${marks[k - 1]} 다음에 ${marks[k]}`);
});

test("'오늘' 아래 한 줄 — 친구 초대 · 별마루 구독 · 앱 받기 누른 사람 · 앱 처음 연 기기, 실패는 위장하지 않는다", () => {
  const today = jsx.slice(jsx.indexOf(">오늘 <"), jsx.indexOf("<PaymentsToday"));
  for (const s of ["referralLine", "subscriptionLine(", "dashboardInstallLine(", "dashboardFirstOpenLine("]) assert.ok(today.includes(s), s);
  assert.match(today, /D\.subscription\.failed/);
  assert.match(today, /D\.appInstall\.failed/);
  assert.match(today, /D\.appFirstOpen\.failed/);
  // 앱 처음 연 기기는 앱 받기 줄 바로 아래(운영자 12-19)
  assert.ok(today.indexOf("dashboardInstallLine(") < today.indexOf("dashboardFirstOpenLine("), "앱 받기 다음에 앱 처음 연 기기");
});

test("뺀 칸 — 앱/웹 표 · 별마루 구독 칸 · 흐름 · 단가 · 펼치는 칸 · 매출의 질 · 가드레일, 그 집계 호출도", () => {
  // 화면(JSX)에 그 칸이 없다
  for (const gone of ["<PlatformTable", "<SubscriptionRow", "<Drilldown", "<GuardrailRow", "<Metric ", "흐름", "단가", "매출의 질", "가드레일", "앱 / 웹"])
    assert.ok(!jsx.includes(gone), `화면에 ${gone} 없음`);
  // 안 그리는 값을 DB 에 묻지 않는다(주석에 이름이 나오는 건 괜찮다 — 호출만 본다)
  for (const rpc of ["admin_layer1_unit", "admin_layer1_guard", "admin_layer1_quality", "admin_layer1_flow"])
    assert.ok(!page.includes(`rpc("${rpc}"`), `${rpc} 호출 없음`);
});
