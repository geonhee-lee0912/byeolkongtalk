// requireConsent — 게스트는 통과, 미동의는 403, 동의는 통과, 조회 실패는 503(막는 쪽으로 실패).
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import type * as Fakes from "./require.fakes.ts";

type ResolveResult = { url: string; format?: string | null; shortCircuit?: boolean };
type RegisterHooks = (hooks: {
  resolve: (s: string, c: unknown, next: (s: string, c?: unknown) => ResolveResult) => ResolveResult;
}) => unknown;
const registerHooks = (nodeModule as unknown as { registerHooks?: RegisterHooks }).registerHooks;

const FAKES_URL = new URL("./require.fakes.ts", import.meta.url).href;
const FAKED = ["/lib/consent/gate.ts", "/lib/supabase.ts", "/lib/logger.ts"];

let loaded: Promise<{ fakes: typeof Fakes; requireConsent: typeof import("./require.ts").requireConsent }> | null = null;
function load() {
  loaded ??= (async () => {
    registerHooks!({
      resolve(specifier, context, next) {
        const r = next(specifier, context);
        return FAKED.some((s) => r.url.endsWith(s)) ? { ...r, url: FAKES_URL } : r;
      },
    });
    const fakes = (await import(FAKES_URL)) as typeof Fakes;
    const { requireConsent } = await import("./require.ts");
    return { fakes, requireConsent };
  })();
  return loaded;
}

const skip = registerHooks ? false : "module.registerHooks 가 없는 Node(< 22.15)";
beforeEach(async () => {
  if (!registerHooks) return;
  (await load()).fakes.reset();
});

test("게스트(userId null)는 조회 없이 통과", { skip }, async () => {
  const { fakes, requireConsent } = await load();
  assert.equal(await requireConsent(null), null);
  assert.deepEqual(fakes.state.calls, []);
});

test("미동의면 403 consent_required + missing", { skip }, async () => {
  const { fakes, requireConsent } = await load();
  fakes.state.missing = ["terms", "sensitive"];
  const res = await requireConsent("u1");
  assert.ok(res);
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: "consent_required", missing: ["terms", "sensitive"] });
});

test("모두 동의면 null", { skip }, async () => {
  const { requireConsent } = await load();
  assert.equal(await requireConsent("u1"), null);
});

test("조회가 던지면 503 consent_check_failed 로 막고 로그를 남긴다", { skip }, async () => {
  const { fakes, requireConsent } = await load();
  fakes.state.throws = true;
  const res = await requireConsent("u1");
  assert.ok(res);
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: "consent_check_failed" });
  assert.equal(fakes.state.logs.length, 1);
});
