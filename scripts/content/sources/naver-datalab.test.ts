import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTrendBody, parseTrend, checkNaverDatalab, fetchTrend } from "./naver-datalab.ts";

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

// 데이터랩은 네이버 클라우드 NAVER API HUB 로 옮겨 갔다(developers.naver.com 키는 401) — 12-05 실호출 200 확인
test("NAVER API HUB 주소·헤더로 부른다", async () => {
  let url = "";
  let headers: Record<string, string> = {};
  const f = (async (u: string, init: RequestInit) => {
    url = u;
    headers = init.headers as Record<string, string>;
    return Response.json({ results: [] });
  }) as unknown as typeof fetch;
  await fetchTrend([{ name: "t", keywords: ["타로"] }], "2026-11-01", "2026-11-30", "month", f, {
    NAVER_DATALAB_CLIENT_ID: "id",
    NAVER_DATALAB_CLIENT_SECRET: "sec",
  });
  assert.equal(url, "https://naverapihub.apigw.ntruss.com/search-trend/v1/search");
  assert.equal(headers["X-NCP-APIGW-API-KEY-ID"], "id");
  assert.equal(headers["X-NCP-APIGW-API-KEY"], "sec");
});
