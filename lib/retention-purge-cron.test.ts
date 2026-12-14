// 보유 기간 만료 파기 cron(app/api/cron/retention-purge) — 되돌릴 수 없는 삭제라 '켜기 전엔 세기만'을 잠근다.
// 실제 라우트를 돌리고 DB·로거만 ./retention-purge-cron.fakes.ts 로 바꿔 끼운다. 지우는 조건 자체는 SQL 함수 몫.
// 파기 뒤 미동의 정리(lib/consent/cleanup.ts)도 같이 돈다 — 응답에 consentCleanup 으로 붙는다(조건은 cleanup.test.ts 몫).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { NextRequest } from "next/server";
import type * as Fakes from "./retention-purge-cron.fakes.ts";
import { BULK_CLEANUP_AT } from "./consent/versions.ts";

// registerHooks 는 Node 22.15·23.5+ 에 있는데 설치된 @types/node(20) 엔 아직 타입이 없다 — 쓰는 모양만 선언한다.
type ResolveResult = { url: string; format?: string | null; shortCircuit?: boolean };
type RegisterHooks = (hooks: {
  resolve: (
    specifier: string,
    context: unknown,
    nextResolve: (specifier: string, context?: unknown) => ResolveResult,
  ) => ResolveResult;
}) => unknown;
const registerHooks = (nodeModule as unknown as { registerHooks?: RegisterHooks }).registerHooks;

const FAKES_URL = new URL("./retention-purge-cron.fakes.ts", import.meta.url).href;
const FAKED = ["/lib/supabase.ts", "/lib/logger.ts"];

let loaded: Promise<{ GET: (request: NextRequest) => Promise<Response>; fakes: typeof Fakes }> | null = null;
function load() {
  loaded ??= (async () => {
    registerHooks!({
      resolve(specifier, context, nextResolve) {
        const r = nextResolve(specifier, context);
        return FAKED.some((suffix) => r.url.endsWith(suffix)) ? { ...r, url: FAKES_URL } : r;
      },
    });
    const fakes = (await import(FAKES_URL)) as typeof Fakes;
    const { GET } = await import("@/app/api/cron/retention-purge/route");
    return { GET, fakes };
  })();
  return loaded;
}

const counts = (executed: boolean, n: number) => ({ executed, withdrawals: n, bonus_claims: n, sensitive_alerts: 0, review_notes: 0, log_ip_ua: n });

// 미동의 정리가 빈 DB 에서 낸 결과(스위치 꺼짐)
const NO_CLEANUP = {
  executed: false,
  withdrawn: 0,
  withdrawFailed: 0,
  conversationsCleared: 0,
  clearFailed: 0,
  withdrawCandidates: 0,
  bulkCandidates: 0,
  refusalRetried: 0,
  refusalRetryFailed: 0,
  stoppedEarly: false,
};
const withCleanup = (purge: object, consentCleanup: object = NO_CLEANUP) => ({ ...purge, consentCleanup });

type Env = { CRON_SECRET?: string; RETENTION_PURGE?: string; CONSENT_CLEANUP_ENABLED?: string };
async function run(env: Env, authorization: string | null, result: typeof Fakes.state.result, readError?: { message: string }) {
  const { GET, fakes } = await load();
  fakes.reset(result);
  if (readError) fakes.state.readError = readError;
  const keys = ["CRON_SECRET", "RETENTION_PURGE", "CONSENT_CLEANUP_ENABLED"] as const;
  const saved = keys.map((k) => process.env[k]);
  for (const k of keys) {
    if (env[k] === undefined) delete process.env[k];
    else process.env[k] = env[k];
  }
  try {
    const res = await GET(
      new NextRequest("http://localhost/api/cron/retention-purge", { headers: authorization ? { authorization } : {} }),
    );
    return { status: res.status, body: await res.json(), state: fakes.state };
  } finally {
    keys.forEach((k, i) => {
      if (saved[i] === undefined) delete process.env[k];
      else process.env[k] = saved[i];
    });
  }
}

const SECRET = "test-cron-secret";
const AUTH = `Bearer ${SECRET}`;

for (const [title, env, auth] of [
  ["시크릿 설정이 없으면", { RETENTION_PURGE: "on" }, "Bearer undefined"],
  ["헤더가 없으면", { CRON_SECRET: SECRET, RETENTION_PURGE: "on" }, null],
  ["시크릿이 틀리면", { CRON_SECRET: SECRET, RETENTION_PURGE: "on" }, "Bearer wrong"],
] as const) {
  test(`${title} 401 — DB 를 안 부른다`, async () => {
    const r = await run(env, auth, { data: counts(true, 1), error: null });
    assert.equal(r.status, 401);
    assert.deepEqual(r.state.calls, []);
  });
}

for (const value of [undefined, "", "off", "true", "1", "ON", " on"]) {
  test(`RETENTION_PURGE=${JSON.stringify(value)} 이면 세기만`, async () => {
    const r = await run({ CRON_SECRET: SECRET, RETENTION_PURGE: value }, AUTH, { data: counts(false, 3), error: null });
    assert.equal(r.status, 200);
    assert.deepEqual(r.state.calls, [{ fn: "purge_expired_records", args: { p_execute: false } }]);
    assert.deepEqual(r.body, withCleanup(counts(false, 3)));
    // 값이 있는데 on 이 아니면 켠 줄 알고 안 도는 것이다 — warn. 비어 있으면(꺼 둔 것) 조용히
    assert.deepEqual(r.state.logs.map((l) => l.level), value ? ["warn"] : []);
  });
}

test('RETENTION_PURGE="on" 이면 지우고, 지운 건수를 info 로 남긴다', async () => {
  const r = await run({ CRON_SECRET: SECRET, RETENTION_PURGE: "on" }, AUTH, { data: counts(true, 2), error: null });
  assert.equal(r.status, 200);
  assert.deepEqual(r.state.calls, [{ fn: "purge_expired_records", args: { p_execute: true } }]);
  assert.deepEqual(r.body, withCleanup(counts(true, 2)));
  assert.equal(r.state.logs.length, 1);
  assert.equal(r.state.logs[0].level, "info");
  assert.deepEqual(r.state.logs[0].ctx, { route: "/api/cron/retention-purge", extra: counts(true, 2) });
});

test("지운 것이 없으면 기록을 남기지 않는다", async () => {
  const r = await run({ CRON_SECRET: SECRET, RETENTION_PURGE: "on" }, AUTH, { data: counts(true, 0), error: null });
  assert.equal(r.status, 200);
  assert.deepEqual(r.state.logs, []);
});

test("검토 메모 사본만 비운 날도 기록한다", async () => {
  const data = { ...counts(true, 0), review_notes: 1 };
  const r = await run({ CRON_SECRET: SECRET, RETENTION_PURGE: "on" }, AUTH, { data, error: null });
  assert.deepEqual(r.state.logs.map((l) => l.level), ["info"]);
});

test("함수가 칸을 늘려도(4-3A) 그 칸만 지운 날을 기록한다", async () => {
  const data = { ...counts(true, 0), usage_ids: 5 };
  const r = await run({ CRON_SECRET: SECRET, RETENTION_PURGE: "on" }, AUTH, { data, error: null });
  assert.deepEqual(r.state.logs.map((l) => l.level), ["info"]);
});

test("DB 오류는 500 + error — 조용히 성공으로 접지 않는다", async () => {
  const error = { message: "purge_expired_records: unknown login provider", code: "P0001" };
  const r = await run({ CRON_SECRET: SECRET, RETENTION_PURGE: "on" }, AUTH, { data: null, error });
  assert.equal(r.status, 500);
  assert.equal(r.body.error, "purge_failed");
  assert.equal(r.state.logs.length, 1);
  assert.equal(r.state.logs[0].level, "error");
  assert.deepEqual(r.state.logs[0].what, error);
  assert.deepEqual(r.state.reads, [], "파기가 실패하면 미동의 정리는 안 돈다");
});

// 미동의 정리는 시행 3개월 뒤부터 기존 회원을 읽는다 — 그 시각으로 시계를 고정한다
const AFTER_BULK = BULK_CLEANUP_AT.getTime() + 86_400_000;

test("미동의 정리 스위치가 꺼져 있으면 세기만 하고 결과를 응답에 붙인다", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: AFTER_BULK });
  const r = await run({ CRON_SECRET: SECRET, RETENTION_PURGE: "on" }, AUTH, { data: counts(true, 0), error: null });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, withCleanup(counts(true, 0)));
  assert.ok(r.state.reads.includes("users"));
  assert.deepEqual(r.state.logs, []);
});

test('CONSENT_CLEANUP_ENABLED="1" 이면 정리가 실제로 돈다(executed)', async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: AFTER_BULK });
  const env = { CRON_SECRET: SECRET, RETENTION_PURGE: "on", CONSENT_CLEANUP_ENABLED: "1" };
  const r = await run(env, AUTH, { data: counts(true, 0), error: null });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, withCleanup(counts(true, 0), { ...NO_CLEANUP, executed: true }));
});

for (const value of ["on", "true", " 1"]) {
  test(`CONSENT_CLEANUP_ENABLED=${JSON.stringify(value)} 이면 세기만 + warn`, async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: AFTER_BULK });
    const env = { CRON_SECRET: SECRET, RETENTION_PURGE: "on", CONSENT_CLEANUP_ENABLED: value };
    const r = await run(env, AUTH, { data: counts(true, 0), error: null });
    assert.equal(r.body.consentCleanup.executed, false);
    // 켠 줄 알고 안 도는 것이다 — RETENTION_PURGE 와 같이 warn
    assert.deepEqual(r.state.logs.map((l) => l.level), ["warn"]);
    assert.match(String(r.state.logs[0].what), /CONSENT_CLEANUP_ENABLED/);
  });
}

test("미동의 정리가 실패하면 500 + consent_cleanup_failed, 파기 건수는 그대로 싣는다", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: AFTER_BULK });
  const env = { CRON_SECRET: SECRET, RETENTION_PURGE: "on", CONSENT_CLEANUP_ENABLED: "1" };
  const r = await run(env, AUTH, { data: counts(true, 2), error: null }, { message: "boom" });
  assert.equal(r.status, 500);
  assert.deepEqual(r.body, { error: "consent_cleanup_failed", ...counts(true, 2) });
  assert.deepEqual(r.state.logs.map((l) => l.level), ["info", "error"]);
});

test("vercel.json 이 이 라우트를 하루 한 번 부른다", () => {
  const { crons } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
    crons: { path: string; schedule: string }[];
  };
  const mine = crons.filter((c) => c.path === "/api/cron/retention-purge");
  assert.equal(mine.length, 1);
  assert.match(mine[0].schedule, /^\d{1,2} \d{1,2} \* \* \*$/);
});
