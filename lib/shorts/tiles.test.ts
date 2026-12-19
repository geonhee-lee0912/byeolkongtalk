import { test } from "node:test";
import assert from "node:assert/strict";
import { shortsTiles, kstWeekday } from "./tiles.ts";
import { FORTUNE_CONFIG, parseFortuneChip } from "../fortune/types.ts";
import { latestOnSaleYear } from "../fortune/yearly.ts";

const MON = new Date("2026-12-21T03:00:00Z");

test("순서와 목적지 — 월→일 고정, 설계 §3 표 그대로", () => {
  const tiles = shortsTiles(MON);
  assert.deepEqual(
    tiles.map((t) => t.category),
    ["pick_card", "compat", "year_table", "fact_bomb", "consult", "fun", "identity"],
  );
  assert.deepEqual(
    tiles.map((t) => t.href),
    ["/tarot", "/fortune/compat", "/fortune?chip=year", "/fortune/fact_bomb", "/", "/fortune?chip=fun", "/fortune?chip=identity"],
  );
  assert.deepEqual(tiles.map((t) => t.day), [1, 2, 3, 4, 5, 6, 0]);
  assert.deepEqual(tiles.map((t) => t.dayLabel), ["월", "화", "수", "목", "금", "토", "일"]);
});

// 상품이 내려가거나 칩 키가 바뀌면 칸이 죽은 곳으로 보낸다 — 여기서 잡는다
test("목적지가 살아 있다 — 상품은 판매 중, 칩은 통과하는 키", () => {
  for (const t of shortsTiles(MON)) {
    if (t.href.startsWith("/fortune/")) {
      const cfg = Object.values(FORTUNE_CONFIG).find((c) => c.href === t.href);
      assert.equal(cfg?.active, true, t.href);
    }
    const chip = t.href.match(/\?chip=(.+)$/)?.[1];
    if (chip) assert.notEqual(parseFortuneChip(chip), null, t.href);
  }
});

test("연도 칸 이름 — 한국 시간 12월 1일에 다음 해로", () => {
  for (const iso of ["2026-11-30T14:59:00Z", "2026-11-30T15:00:00Z"]) {
    const now = new Date(iso);
    const year = shortsTiles(now).find((t) => t.category === "year_table")!;
    assert.ok(year.name.includes(String(latestOnSaleYear(now))), `${iso} → ${year.name}`);
  }
  assert.notEqual(latestOnSaleYear(new Date("2026-11-30T14:59:00Z")), latestOnSaleYear(new Date("2026-11-30T15:00:00Z")));
});

test("kstWeekday — 손님 시간대와 상관없이 한국 자정에 넘어간다", () => {
  assert.equal(kstWeekday(new Date("2026-12-20T14:59:00Z")), 0);
  assert.equal(kstWeekday(new Date("2026-12-20T15:00:00Z")), 1);
});

// 디자인 규칙(화면 글자에 이모지 금지, lib/design-rules.test.ts) — 칸 그림은 이미 있는 상품 아이콘 파일이다
test("칸 아이콘 — public 에 실제로 있는 그림 파일", async () => {
  const { existsSync } = await import("node:fs");
  // 2028-12 = 2029판 그림이 아직 없는 해 — 없는 그림을 가리키지 않아야 한다(최종 리뷰)
  for (const iso of ["2026-11-30T14:59:00Z", "2026-12-21T03:00:00Z", "2028-12-05T00:00:00Z"]) {
    for (const t of shortsTiles(new Date(iso))) {
      assert.match(t.icon, /^\/icons\/fortune\/[a-z0-9_]+\.webp$/, t.category);
      assert.ok(existsSync(`public${t.icon}`), `${iso} ${t.icon}`);
    }
  }
});
