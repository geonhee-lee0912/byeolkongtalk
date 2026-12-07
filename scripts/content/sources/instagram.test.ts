import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseInsights, fetchReels, refreshIgToken, checkInstagram, REEL_METRICS } from "./instagram.ts";

const env = { IG_USER_ID: "17841", IG_ACCESS_TOKEN: "tok" };
const tokFile = () => join(mkdtempSync(join(tmpdir(), "ig-")), "t.json");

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
  const reels = await fetchReels("2026-12-01", { fetchFn: f, env, tokensPath: tokFile() });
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
  const [r] = await fetchReels("2026-12-01", { fetchFn: f, env, tokensPath: tokFile() });
  assert.equal(r.metrics.reach, 7);
  assert.equal("views" in r.metrics, false);
});

test("refreshIgToken — 실패하면 토큰 파일을 건드리지 않는다", async () => {
  const p = tokFile();
  writeFileSync(p, '{"ig_access_token":"old","other":1}');
  const before = readFileSync(p);
  const r = await refreshIgToken({ fetchFn: (async () => new Response("x", { status: 500 })) as typeof fetch, env, tokensPath: p });
  assert.equal(r.ok, false);
  assert.ok(readFileSync(p).equals(before));
});

test("refreshIgToken — 성공하면 새 토큰, 다른 키는 그대로", async () => {
  const p = tokFile();
  writeFileSync(p, '{"ig_access_token":"old","other":1}');
  const f = (async () => Response.json({ access_token: "new", expires_in: 5184000 })) as typeof fetch;
  const r = await refreshIgToken({ fetchFn: f, env, tokensPath: p });
  const saved = JSON.parse(readFileSync(p, "utf8"));
  assert.equal(r.ok, true);
  assert.equal(r.expiresInDays, 60);
  assert.equal(saved.ig_access_token, "new");
  assert.equal(saved.other, 1);
});

test("checkInstagram — 190(토큰 만료)이면 '만료'", async () => {
  const f = (async () => Response.json({ error: { code: 190, message: "expired" } }, { status: 400 })) as typeof fetch;
  const r = await checkInstagram({ fetchFn: f, env, tokensPath: tokFile() });
  assert.equal(r.ok, false);
  assert.ok(r.detail.includes("만료"), r.detail);
});

function tokenSeen() {
  const seen: string[] = [];
  const f = (async (input: string) => {
    const u = new URL(input);
    seen.push(u.searchParams.get("access_token") ?? "");
    if (u.pathname.includes("refresh_access_token")) return Response.json({ access_token: "refreshed", expires_in: 5184000 });
    return Response.json({ username: "byeolkong" });
  }) as unknown as typeof fetch;
  return { seen, f };
}

test("갱신한 토큰은 env 가 그대로인 동안 계속 쓴다", async () => {
  const p = tokFile();
  const { seen, f } = tokenSeen();
  assert.equal((await refreshIgToken({ fetchFn: f, env, tokensPath: p })).ok, true);
  await checkInstagram({ fetchFn: f, env, tokensPath: p });
  assert.equal(seen.at(-1), "refreshed");
});

test("운영자가 env 에 새 토큰을 넣으면 파일의 옛(죽은) 토큰 대신 그걸 쓴다", async () => {
  const p = tokFile();
  const { seen, f } = tokenSeen();
  await refreshIgToken({ fetchFn: f, env, tokensPath: p });
  await checkInstagram({ fetchFn: f, env: { ...env, IG_ACCESS_TOKEN: "tok-new" }, tokensPath: p });
  assert.equal(seen.at(-1), "tok-new");
});

test("토큰 파일에 env 토큰 원문은 남기지 않는다(지문만)", async () => {
  const p = tokFile();
  const { f } = tokenSeen();
  await refreshIgToken({ fetchFn: f, env, tokensPath: p });
  assert.equal(readFileSync(p, "utf8").includes('"tok"'), false);
});

// 12-07 운영자: 어디서 빠졌는지 보고 싶다 — API 가 주는 건 평균 시청 시간과 '3초 안에 넘긴 비율'뿐(초 단위 곡선 없음)
test("릴스 지표에 3초 안 넘김 비율(reels_skip_rate)을 같이 받는다", () => {
  assert.ok((REEL_METRICS as readonly string[]).includes("reels_skip_rate"));
  assert.ok((REEL_METRICS as readonly string[]).includes("ig_reels_avg_watch_time"));
});
