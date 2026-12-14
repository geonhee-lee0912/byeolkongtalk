// 계약: 상담 결과 공유를 닫았다(운영자 12-11) — 이미 나간 카톡 미리보기 그림 주소도 상담 내용 없이 일반 그림만 낸다.
// 실제 라우트를 돌리고 DB·글꼴 받기만 바꿔 끼운다. 리딩·대화를 아예 읽지 않는다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as nodeModule from "node:module";
import type * as Fakes from "./consult-og-closed.fakes.ts";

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

const FAKES_URL = new URL("./consult-og-closed.fakes.ts", import.meta.url).href;
const ID = "00000000-0000-4000-8000-000000000000";

type Get = (req: Request, ctx: { params: Promise<{ readingId: string }> }) => Promise<Response>;
type Routes = { tarot: Get; saju: Get; fakes: typeof Fakes };
let loaded: Promise<Routes> | null = null;
function load(): Promise<Routes> {
  loaded ??= (async () => {
    registerHooks!({
      resolve(specifier, context, nextResolve) {
        const r = nextResolve(specifier, context);
        return r.url.endsWith("/lib/supabase.ts") ? { ...r, url: FAKES_URL } : r;
      },
    });
    const fakes = (await import(FAKES_URL)) as typeof Fakes;
    const tarot = (await import("@/app/api/og/tarot/[readingId]/route")).GET as Get;
    const saju = (await import("@/app/api/og/saju/[readingId]/route")).GET as Get;
    return { tarot, saju, fakes };
  })();
  return loaded;
}

async function call(kind: "tarot" | "saju", query = "") {
  const routes = await load();
  routes.fakes.state.reads = 0;
  const realFetch = globalThis.fetch;
  // 글꼴 CDN 대신 저장소 글꼴 — 테스트가 네트워크를 안 탄다
  globalThis.fetch = (async (url: unknown) =>
    String(url).endsWith(".otf")
      ? new Response(new Uint8Array(readFileSync("public/fonts/Cafe24Ssurround.otf")))
      : new Response("", { status: 404 })) as typeof fetch;
  try {
    const res = await routes[kind](new Request(`http://localhost/api/og/${kind}/${ID}${query}`), {
      params: Promise.resolve({ readingId: ID }),
    });
    const body = Buffer.from(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
    return { status: res.status, body, reads: routes.fakes.state.reads };
  } finally {
    globalThis.fetch = realFetch;
  }
}

test("타로·사주 상담 공유 그림은 리딩을 읽지 않고 일반 그림을 낸다", async () => {
  for (const [kind, query] of [["tarot", ""], ["tarot", "?format=instagram"], ["saju", ""]] as const) {
    const r = await call(kind, query);
    assert.equal(r.status, 200, kind + query);
    assert.equal(r.body.subarray(1, 4).toString(), "PNG", kind + query);
    assert.equal(r.reads, 0, kind + query);
  }
});
