import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTrendBody, parseTrend, checkNaverDatalab } from "./naver-datalab.ts";

test("그룹은 최대 5개", () => {
  const g = Array.from({ length: 6 }, (_, i) => ({ name: `g${i}`, keywords: ["a"] }));
  assert.throws(() => buildTrendBody(g, "2026-11-01", "2026-11-30", "week"), /5/);
});

test("그룹당 키워드는 최대 20개", () => {
  const kw = Array.from({ length: 21 }, (_, i) => `k${i}`);
  assert.throws(() => buildTrendBody([{ name: "g", keywords: kw }], "2026-11-01", "2026-11-30", "week"), /20/);
});

test("요청 본문 모양", () => {
  assert.deepEqual(buildTrendBody([{ name: "재회", keywords: ["재회운"] }], "2026-11-01", "2026-11-30", "week"), {
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    timeUnit: "week",
    keywordGroups: [{ groupName: "재회", keywords: ["재회운"] }],
  });
});

test("parseTrend", () => {
  assert.deepEqual(parseTrend({ results: [{ title: "재회", data: [{ period: "2026-11-01", ratio: 100 }] }] }), [
    { group: "재회", points: [{ period: "2026-11-01", ratio: 100 }] },
  ]);
});

test("403 이면 실패", async () => {
  const f = (async () => new Response("forbidden", { status: 403 })) as typeof fetch;
  const r = await checkNaverDatalab(f, { NAVER_DATALAB_CLIENT_ID: "a", NAVER_DATALAB_CLIENT_SECRET: "b" });
  assert.equal(r.ok, false);
  assert.ok(r.detail.includes("403"));
});
