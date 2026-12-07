import { test } from "node:test";
import assert from "node:assert/strict";
import { parseInsights, fetchReels, checkInstagram, REEL_METRICS } from "./instagram.ts";

const env = { IG_USER_ID: "17841", IG_ACCESS_TOKEN: "tok" };

test("parseInsights — values[0] 와 total_value 둘 다 읽는다", () => {
  assert.deepEqual(
    parseInsights({ data: [{ name: "reach", values: [{ value: 120 }] }, { name: "views", total_value: { value: 300 } }] }),
    { reach: 120, views: 300 },
  );
});

function router(routes: (u: URL) => Response) {
  return (async (input: string) => routes(new URL(input))) as unknown as typeof fetch;
}

test("fetchReels — 릴스만, 기준일 이후만", async () => {
  const f = router((u) => {
    if (u.pathname.endsWith("/media"))
      return Response.json({
        data: [
          { id: "1", media_product_type: "REELS", permalink: "p1", timestamp: "2026-12-06T10:00:00+0000", caption: "a" },
          { id: "2", media_product_type: "FEED", permalink: "p2", timestamp: "2026-12-06T10:00:00+0000", caption: "b" },
          { id: "3", media_product_type: "REELS", permalink: "p3", timestamp: "2026-11-01T10:00:00+0000", caption: "c" },
        ],
      });
    return Response.json({ data: [{ name: "reach", values: [{ value: 5 }] }] });
  });
  const reels = await fetchReels("2026-12-01", { fetchFn: f, env });
  assert.deepEqual(reels.map((r) => r.id), ["1"]);
});

test("fetchReels — 묶음 요청이 400 이면 지표를 하나씩, 실패한 지표만 빠진다", async () => {
  const f = router((u) => {
    if (u.pathname.endsWith("/media"))
      return Response.json({ data: [{ id: "1", media_product_type: "REELS", permalink: "p", timestamp: "2026-12-06T10:00:00+0000" }] });
    const m = u.searchParams.get("metric") ?? "";
    if (m.includes(",") || m === "views") return new Response("bad metric", { status: 400 });
    return Response.json({ data: [{ name: m, values: [{ value: 7 }] }] });
  });
  const [r] = await fetchReels("2026-12-01", { fetchFn: f, env });
  assert.equal(r.metrics.reach, 7);
  assert.equal("views" in r.metrics, false);
});

test("checkInstagram — 190(토큰 무효)이면 '무효'", async () => {
  const f = (async () => Response.json({ error: { code: 190, message: "expired" } }, { status: 400 })) as typeof fetch;
  const r = await checkInstagram({ fetchFn: f, env });
  assert.equal(r.ok, false);
  assert.ok(r.detail.includes("무효"), r.detail);
});

// 12-07: 메타 새 화면은 통합 로그인(시스템 사용자 토큰, 만료 없음)만 준다 — 페이스북 그래프 주소로 부르고 갱신은 없다
test("페이스북 그래프 주소로, env 토큰을 그대로 쓴다", async () => {
  const seen: URL[] = [];
  const f = (async (input: string) => {
    seen.push(new URL(input));
    return Response.json({ username: "byeolkong" });
  }) as unknown as typeof fetch;
  const r = await checkInstagram({ fetchFn: f, env });
  assert.equal(r.ok, true);
  assert.equal(seen[0].host, "graph.facebook.com");
  assert.equal(seen[0].searchParams.get("access_token"), "tok");
  assert.match(r.detail, /@byeolkong/);
});

// 12-07 운영자: 어디서 빠졌는지 보고 싶다 — API 가 주는 건 평균 시청 시간과 '3초 안에 넘긴 비율'뿐(초 단위 곡선 없음)
test("릴스 지표에 3초 안 넘김 비율(reels_skip_rate)을 같이 받는다", () => {
  assert.ok((REEL_METRICS as readonly string[]).includes("reels_skip_rate"));
  assert.ok((REEL_METRICS as readonly string[]).includes("ig_reels_avg_watch_time"));
});
