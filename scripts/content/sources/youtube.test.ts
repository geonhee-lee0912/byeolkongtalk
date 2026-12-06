import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseShortsReport, checkYoutube, fetchShorts } from "./youtube.ts";

const env = { YT_OAUTH_CLIENT_ID: "id", YT_OAUTH_CLIENT_SECRET: "sec" };
function tokFile(content?: object) {
  const p = join(mkdtempSync(join(tmpdir(), "yt-")), "t.json");
  if (content) writeFileSync(p, JSON.stringify(content));
  return p;
}

test("parseShortsReport — 열 이름 순서대로 풀어 쓴다", () => {
  const json = {
    columnHeaders: ["video", "views", "engagedViews", "estimatedMinutesWatched", "averageViewDuration", "likes", "shares"].map((name) => ({ name })),
    rows: [["abc", 100, 80, 30, 12, 5, 1]],
  };
  assert.deepEqual(parseShortsReport(json), [
    { videoId: "abc", views: 100, engagedViews: 80, minutesWatched: 30, avgViewDurationSec: 12, likes: 5, shares: 1 },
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
