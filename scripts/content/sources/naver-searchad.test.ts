import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { signSearchAd, parseKeywordTool, fetchKeywordVolumes, checkNaverSearchAd } from "./naver-searchad.ts";

const env = { NAVER_SEARCHAD_API_KEY: "k", NAVER_SEARCHAD_SECRET: "secret", NAVER_SEARCHAD_CUSTOMER_ID: "1" };

test("서명 — timestamp.method.uri 의 HMAC-SHA256 base64", () => {
  const expected = createHmac("sha256", "secret").update("1700000000000.GET./keywordstool").digest("base64");
  assert.equal(signSearchAd("1700000000000", "GET", "/keywordstool", "secret"), expected);
});

test("parseKeywordTool — '< 10' 은 숫자가 아니라 '<10'", () => {
  assert.deepEqual(
    parseKeywordTool({ keywordList: [{ relKeyword: "재회운", monthlyPcQcCnt: "< 10", monthlyMobileQcCnt: 1230 }] }),
    [{ keyword: "재회운", pc: "<10", mobile: 1230 }],
  );
});

test("힌트는 최대 5개", async () => {
  await assert.rejects(fetchKeywordVolumes(["a", "b", "c", "d", "e", "f"], fetch, env), /최대 5/);
});

test("힌트의 띄어쓰기는 빼고 보낸다(API 가 공백을 거절)", async () => {
  let url = "";
  const f = (async (u: string) => {
    url = u;
    return Response.json({ keywordList: [] });
  }) as unknown as typeof fetch;
  await fetchKeywordVolumes(["연인 카드 뜻"], f, env);
  assert.ok(new URL(url).searchParams.get("hintKeywords") === "연인카드뜻", url);
});

test("401 이면 연결 확인 실패", async () => {
  const f = (async () => new Response("denied", { status: 401 })) as typeof fetch;
  const r = await checkNaverSearchAd(f, env);
  assert.equal(r.ok, false);
  assert.ok(r.detail.includes("401"));
});

test("열쇠가 없으면 연결 안 됨", async () => {
  const r = await checkNaverSearchAd(fetch, {});
  assert.equal(r.ok, false);
  assert.ok(r.detail.startsWith("연결 안 됨"));
});
