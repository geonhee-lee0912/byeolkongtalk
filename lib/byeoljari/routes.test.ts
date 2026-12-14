// 인연 별자리 만들기·참여 라우트 — 만 14세 미만 생일은 400 under_14 로 DB 를 건드리기 전에 막고, 만 14세 이상은 통과한다.
// 의존성은 resolve 훅으로 ./routes.fakes.ts 로 바꿔 끼운다(lib/auth/withdraw-route.test.ts 와 같은 방식).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { NextRequest } from "next/server";
import type * as Fakes from "./routes.fakes.ts";

type ResolveResult = { url: string; format?: string | null; shortCircuit?: boolean };
type RegisterHooks = (hooks: {
  resolve: (
    specifier: string,
    context: unknown,
    nextResolve: (specifier: string, context?: unknown) => ResolveResult,
  ) => ResolveResult;
}) => unknown;
const registerHooks = (nodeModule as unknown as { registerHooks?: RegisterHooks }).registerHooks;

const FAKES_URL = new URL("./routes.fakes.ts", import.meta.url).href;
const FAKED = ["/lib/supabase.ts", "/lib/session.ts", "/lib/logger.ts"];

type Handler = (request: NextRequest, ctx?: { params: Promise<{ shareId: string }> }) => Promise<Response>;
type Loaded = { create: Handler; join: Handler; fakes: typeof Fakes };
let loaded: Promise<Loaded> | null = null;
function load(): Promise<Loaded> {
  loaded ??= (async () => {
    registerHooks!({
      resolve(specifier, context, nextResolve) {
        const r = nextResolve(specifier, context);
        return FAKED.some((suffix) => r.url.endsWith(suffix)) ? { ...r, url: FAKES_URL } : r;
      },
    });
    const fakes = (await import(FAKES_URL)) as typeof Fakes;
    const { POST: create } = await import("@/app/api/fortune/byeoljari/route");
    const { POST: join } = await import("@/app/api/fortune/byeoljari/[shareId]/join/route");
    return { create: create as Handler, join: join as Handler, fakes };
  })();
  return loaded;
}

const year = new Date().getFullYear();
const CHILD = `${year - 10}-06-15`;
const ADULT = `${year - 20}-06-15`;
const ctx = { params: Promise.resolve({ shareId: "abc123" }) };
const post = (body: unknown) =>
  new NextRequest("http://localhost:3000/api/fortune/byeoljari", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

test("만들기 — 만 14세 미만 생일은 400 under_14, 저장하지 않는다", async () => {
  const { create, fakes } = await load();
  fakes.reset();
  const res = await create(post({ displayName: "아이", birthDate: CHILD }));
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { ok: false, reason: "under_14" });
  assert.ok(!fakes.state.calls.some((c) => c.startsWith("insert:")), "저장이 일어났다");
});

test("만들기 — 만 14세 이상은 통과해 저장한다", async () => {
  const { create, fakes } = await load();
  fakes.reset();
  const res = await create(post({ displayName: "어른", birthDate: ADULT }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ok, true);
  assert.ok(fakes.state.calls.includes("insert:star_map_members"));
});

test("참여(대신 넣기 포함) — 만 14세 미만 생일은 400 under_14, DB 조회도 하지 않는다", async () => {
  const { join, fakes } = await load();
  fakes.reset();
  const res = await join(post({ displayName: "아이", birthDate: CHILD, relationType: "friend" }), ctx);
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { ok: false, reason: "under_14" });
  assert.deepEqual(fakes.state.calls, []);
});

test("참여 — 만 14세 이상은 under_14 로 막히지 않는다(없는 별자리라 404)", async () => {
  const { join, fakes } = await load();
  fakes.reset();
  const res = await join(post({ displayName: "어른", birthDate: ADULT }), ctx);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).reason, "not_found");
});
