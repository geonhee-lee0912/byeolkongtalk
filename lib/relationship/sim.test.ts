// lib/relationship/sim.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { stripSimMarkers, appendPersonalityNote, resolveFunding, simCount } from "./sim.ts";

test("시뮬 회수 표기 — 런웨이 라벨(소진 시 null) + 주간 라벨/가용성", () => {
  assert.deepEqual(simCount({ funding: "runway", cost: 0, runwayRemaining: 2, weeklyAvailable: true }),
    { runwayLabel: "무료 2회 남음", weeklyLabel: "주 1회 무료", weeklyAvailable: true });
  assert.deepEqual(simCount({ funding: "hook", cost: 0, runwayRemaining: 0, weeklyAvailable: true }),
    { runwayLabel: null, weeklyLabel: "주 1회 무료", weeklyAvailable: true });
  assert.deepEqual(simCount({ funding: "paid", cost: 15, runwayRemaining: 0, weeklyAvailable: false }),
    { runwayLabel: null, weeklyLabel: "주 1회 무료", weeklyAvailable: false });
  assert.equal(simCount(null), null);
});

test("personality append — 빈 기존값이면 불릿으로 시작", () => {
  assert.equal(appendPersonalityNote(null, "사실 낯을 많이 가려"), "· 사실 낯을 많이 가려");
  assert.equal(appendPersonalityNote("", "낯가림"), "· 낯가림");
  assert.equal(appendPersonalityNote("   ", "낯가림"), "· 낯가림");
});

test("personality append — 기존값 있으면 개행+불릿으로 누적", () => {
  assert.equal(appendPersonalityNote("무뚝뚝함", "사실 다정해"), "무뚝뚝함\n· 사실 다정해");
});

test("personality append — 노트 앞뒤 공백 정리", () => {
  assert.equal(appendPersonalityNote("A", "  낯가림  "), "A\n· 낯가림");
});

test("런웨이 소진 전엔 무조건 runway", () => {
  const now = new Date("2026-08-14T00:00:00Z");
  assert.equal(resolveFunding({ runwayUsed: 0, hookLastAt: null, now }), "runway");
  assert.equal(resolveFunding({ runwayUsed: 2, hookLastAt: null, now }), "runway");
});

test("런웨이 소진 후 훅 이력 없으면 hook", () => {
  const now = new Date("2026-08-14T00:00:00Z");
  assert.equal(resolveFunding({ runwayUsed: 3, hookLastAt: null, now }), "hook");
});

test("훅은 7일 롤링 — 6일 전이면 paid, 7일 전이면 hook", () => {
  const now = new Date("2026-08-14T00:00:00Z");
  const sixDays = new Date("2026-08-08T00:00:00Z").toISOString();  // 6일 전
  const sevenDays = new Date("2026-08-07T00:00:00Z").toISOString(); // 7일 전
  assert.equal(resolveFunding({ runwayUsed: 3, hookLastAt: sixDays, now }), "paid");
  assert.equal(resolveFunding({ runwayUsed: 5, hookLastAt: sevenDays, now }), "hook");
});

test("stripSimMarkers 는 SEND·PORTRAIT 둘 다 제거", () => {
  const raw = "본문\n[PORTRAIT:x]\n[SEND:y]";
  assert.equal(stripSimMarkers(raw), "본문");
});

