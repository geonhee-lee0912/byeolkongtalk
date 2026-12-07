import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseShortsReport, checkYoutube, fetchShorts, fetchRetention, parseRetention, summarizeRetention } from "./youtube.ts";

const env = { YT_OAUTH_CLIENT_ID: "id", YT_OAUTH_CLIENT_SECRET: "sec" };
function tokFile(content?: object) {
  const p = join(mkdtempSync(join(tmpdir(), "yt-")), "t.json");
  if (content) writeFileSync(p, JSON.stringify(content));
  return p;
}

test("parseShortsReport — 열 이름 순서대로 풀어 쓴다", () => {
  const json = {
    columnHeaders: ["video", "views", "engagedViews", "estimatedMinutesWatched", "averageViewDuration", "averageViewPercentage", "likes", "shares"].map((name) => ({ name })),
    rows: [["abc", 100, 80, 30, 12, 40, 5, 1]],
  };
  assert.deepEqual(parseShortsReport(json), [
    { videoId: "abc", views: 100, engagedViews: 80, minutesWatched: 30, avgViewDurationSec: 12, avgViewPct: 40, likes: 5, shares: 1 },
  ]);
});

test("refresh token 이 없으면 로그인부터", async () => {
  const r = await checkYoutube({ env, tokensPath: tokFile() });
  assert.deepEqual(r, { source: "유튜브", ok: false, detail: "연결 안 됨: youtube-login 을 먼저 실행" });
});

test("invalid_grant 면 다시 로그인", async () => {
  const f = (async () => Response.json({ error: "invalid_grant" }, { status: 400 })) as typeof fetch;
  const r = await checkYoutube({ fetchFn: f, env, tokensPath: tokFile({ yt_refresh_token: "r" }) });
  assert.equal(r.ok, false);
  assert.ok(r.detail.includes("다시 로그인"), r.detail);
});

test("fetchShorts — 쇼츠만 거르는 조건을 붙여 부른다", async () => {
  let reportUrl = "";
  const f = (async (u: string) => {
    if (u.includes("oauth2")) return Response.json({ access_token: "a" });
    reportUrl = u;
    return Response.json({ columnHeaders: [], rows: [] });
  }) as unknown as typeof fetch;
  await fetchShorts("2026-12-01", "2026-12-07", { fetchFn: f, env, tokensPath: tokFile({ yt_refresh_token: "r" }) });
  const q = new URL(reportUrl).searchParams;
  assert.equal(q.get("filters"), "creatorContentType==SHORTS");
  assert.equal(q.get("ids"), "channel==MINE");
});

// 12-07 운영자: 초 단위로 어디서 빠졌는지 — 시청 지속 보고서(영상 하나에 100구간)
function retentionJson(watch: (i: number) => number) {
  return {
    columnHeaders: [{ name: "elapsedVideoTimeRatio" }, { name: "audienceWatchRatio" }, { name: "relativeRetentionPerformance" }],
    rows: Array.from({ length: 100 }, (_, i) => [(i + 1) / 100, watch(i), 0.6]),
  };
}

test("fetchRetention — 영상 하나만 걸러 시청 지속 구간을 부른다", async () => {
  let reportUrl = "";
  const f = (async (u: string) => {
    if (u.includes("oauth2")) return Response.json({ access_token: "a" });
    reportUrl = u;
    return Response.json(retentionJson(() => 1));
  }) as unknown as typeof fetch;
  const pts = await fetchRetention("vid1", "2026-12-01", "2026-12-07", { fetchFn: f, env, tokensPath: tokFile({ yt_refresh_token: "r" }) });
  const q = new URL(reportUrl).searchParams;
  assert.equal(q.get("filters"), "video==vid1");
  assert.equal(q.get("dimensions"), "elapsedVideoTimeRatio");
  assert.match(q.get("metrics") ?? "", /audienceWatchRatio/);
  assert.equal(pts.length, 100);
});

test("parseRetention — 열 이름으로 풀고 구간 순서대로", () => {
  const pts = parseRetention(retentionJson((i) => 1 - i / 200));
  assert.deepEqual(pts[0], { ratio: 0.01, watch: 1, relative: 0.6 });
  assert.equal(pts[99].ratio, 1);
});

test("summarizeRetention — 3초·중간·끝 남은 비율과 가장 크게 빠진 곳을 초로", () => {
  // 30초 영상: 처음엔 100%, 40%(12초) 지점에서 한 번에 30%p 빠지고 그 뒤 천천히
  const pts = parseRetention(retentionJson((i) => (i < 40 ? 1 : 0.7 - (i - 40) / 1000)));
  const s = summarizeRetention(pts, 30)!;
  assert.equal(s.at3sPct, 100);
  assert.equal(s.midPct, 69);
  assert.equal(s.endPct, 64);
  assert.deepEqual(s.biggestDrop, { fromSec: 11.7, toSec: 13.2, dropPct: 30 });
  assert.equal(s.relative, 0.6);
});

test("summarizeRetention — 길이를 모르면 초 대신 비율만, 구간이 없으면 null", () => {
  const pts = parseRetention(retentionJson((i) => (i < 40 ? 1 : 0.7)));
  const s = summarizeRetention(pts, undefined);
  assert.equal(s?.at3sPct, undefined);
  assert.deepEqual(s?.biggestDrop, { fromPct: 39, toPct: 44, dropPct: 30 });
  assert.equal(summarizeRetention([], 30), null);
});
