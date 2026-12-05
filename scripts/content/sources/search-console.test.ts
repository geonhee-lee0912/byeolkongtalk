import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateKeyPair, exportPKCS8, decodeJwt } from "jose";
import { buildServiceAccountJwt, parseSearchRows, checkSearchConsole } from "./search-console.ts";

async function fakeSa() {
  const { privateKey } = await generateKeyPair("RS256", { extractable: true });
  return { client_email: "reader@x.iam.gserviceaccount.com", private_key: await exportPKCS8(privateKey) };
}

test("서비스 계정 JWT — 읽기 범위·토큰 주소·1시간", async () => {
  const jwt = await buildServiceAccountJwt(await fakeSa(), 1_700_000_000);
  const c = decodeJwt(jwt);
  assert.equal(c.iss, "reader@x.iam.gserviceaccount.com");
  assert.equal(c.scope, "https://www.googleapis.com/auth/webmasters.readonly");
  assert.equal(c.aud, "https://oauth2.googleapis.com/token");
  assert.equal((c.exp as number) - (c.iat as number), 3600);
});

test("parseSearchRows — keys 를 검색어·페이지로 푼다", () => {
  const rows = parseSearchRows({
    rows: [{ keys: ["재회 타로", "https://x/guide/q/a"], clicks: 3, impressions: 40, ctr: 0.075, position: 8.2 }],
  });
  assert.deepEqual(rows, [
    { query: "재회 타로", page: "https://x/guide/q/a", clicks: 3, impressions: 40, ctr: 0.075, position: 8.2 },
  ]);
  assert.deepEqual(parseSearchRows({}), []);
});

test("checkSearchConsole — 열쇠가 없으면 연결 안 됨", async () => {
  const r = await checkSearchConsole(fetch, {});
  assert.deepEqual(r, { source: "서치콘솔", ok: false, detail: "연결 안 됨: GSC_SERVICE_ACCOUNT_FILE" });
});

test("checkSearchConsole — 401 이면 실패와 상태 코드", async () => {
  const p = join(mkdtempSync(join(tmpdir(), "gsc-")), "sa.json");
  writeFileSync(p, JSON.stringify(await fakeSa()));
  const f401 = (async () => new Response("no", { status: 401 })) as typeof fetch;
  const r = await checkSearchConsole(f401, { GSC_SERVICE_ACCOUNT_FILE: p, GSC_SITE_URL: "sc-domain:x.com" });
  assert.equal(r.ok, false);
  assert.ok(r.detail.includes("401"), r.detail);
});
