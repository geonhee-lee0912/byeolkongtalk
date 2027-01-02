import { test } from "node:test";
import assert from "node:assert/strict";
import { shortsTiles } from "./tiles.ts";
import { FORTUNE_CONFIG, parseFortuneChip, fortuneConfigByKey } from "../fortune/types.ts";
import { latestOnSaleYear } from "../fortune/yearly.ts";

const JAN = new Date("2027-01-04T03:00:00Z");

test("순서와 목적지 — 연애 시리즈 위, 사주 시리즈 아래(운영자 01-02)", () => {
  const tiles = shortsTiles(JAN);
  assert.deepEqual(
    tiles.map((t) => t.category),
    ["pick_card", "yes_no", "month_love", "compat", "year_table", "fact_bomb", "fun", "wealth"],
  );
  assert.deepEqual(
    tiles.map((t) => t.href),
    [
      "/tarot",
      "/",
      "/fortune/love_year",
      "/fortune/compat",
      "/fortune/saju_2027",
      "/fortune/fact_bomb",
      "/fortune?chip=fun",
      "/fortune/wealth_year",
    ],
  );
  assert.deepEqual(tiles.map((t) => t.group), ["love", "love", "love", "love", "saju", "saju", "saju", "saju"]);
});

// 쇼츠는 지난 영상도 계속 노출된다 — 요일로 안내하지 않는다(운영자 01-02)
test("칸에 요일이 없다", () => {
  for (const t of shortsTiles(JAN)) {
    assert.equal("day" in t, false, t.category);
    assert.doesNotMatch(t.name + t.blurb, /[월화수목금토일]요일/, t.category);
  }
});

// 상품이 내려가거나 칩 키가 바뀌면 칸이 죽은 곳으로 보낸다 — 여기서 잡는다
test("목적지가 살아 있다 — 상품은 판매 중, 칩은 통과하는 키", () => {
  for (const iso of ["2027-01-04T03:00:00Z", "2027-12-05T03:00:00Z"]) {
    const now = new Date(iso);
    for (const t of shortsTiles(now)) {
      const path = t.href.split("?")[0];
      if (path.startsWith("/fortune/")) {
        const cfg =
          fortuneConfigByKey(path.slice("/fortune/".length), now) ??
          Object.values(FORTUNE_CONFIG).find((c) => c.href === path);
        assert.equal(cfg?.active, true, `${iso} ${t.href}`);
      }
      const chip = t.href.match(/\?chip=(.+)$/)?.[1];
      if (chip) assert.notEqual(parseFortuneChip(chip), null, t.href);
    }
  }
});

test("연도 칸 — 이름과 주소가 한국 시간 12월 1일에 다음 해로", () => {
  for (const iso of ["2026-11-30T14:59:00Z", "2026-11-30T15:00:00Z"]) {
    const now = new Date(iso);
    const y = String(latestOnSaleYear(now));
    const tiles = shortsTiles(now);
    const year = tiles.find((t) => t.category === "year_table")!;
    assert.ok(year.name.includes(y), `${iso} → ${year.name}`);
    for (const c of ["month_love", "wealth"] as const) {
      assert.ok(tiles.find((t) => t.category === c)!.blurb.includes(y), `${iso} ${c}`);
    }
  }
  assert.equal(shortsTiles(new Date("2026-11-30T14:59:00Z")).find((t) => t.category === "year_table")!.href, "/fortune/saju_full");
  assert.equal(shortsTiles(new Date("2026-11-30T15:00:00Z")).find((t) => t.category === "year_table")!.href, "/fortune/saju_2027");
});

// 디자인 규칙(화면 글자에 이모지 금지, lib/design-rules.test.ts) — 칸 그림은 이미 있는 상품 아이콘 파일이다
test("칸 아이콘 — public 에 실제로 있는 그림 파일", async () => {
  const { existsSync } = await import("node:fs");
  // 2028-12 = 2029판 그림이 아직 없는 해 — 없는 그림을 가리키지 않아야 한다
  for (const iso of ["2026-11-30T14:59:00Z", "2027-01-04T03:00:00Z", "2028-12-05T00:00:00Z"]) {
    for (const t of shortsTiles(new Date(iso))) {
      assert.match(t.icon, /^\/icons\/fortune\/[a-z0-9_]+\.webp$/, t.category);
      assert.ok(existsSync(`public${t.icon}`), `${iso} ${t.icon}`);
    }
  }
});
