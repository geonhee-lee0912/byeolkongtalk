import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readEnv, readTokens, writeTokensAtomic } from "./creds.ts";

const dir = () => mkdtempSync(join(tmpdir(), "content-creds-"));

test("writeTokensAtomic 은 기존 키를 지키고 새 키를 더한다", () => {
  const p = join(dir(), "t.json");
  writeFileSync(p, JSON.stringify({ a: 1 }));
  writeTokensAtomic({ b: 2 }, p);
  assert.deepEqual(JSON.parse(readFileSync(p, "utf8")), { a: 1, b: 2 });
});

test("readTokens 는 파일이 없으면 빈 객체", () => {
  assert.deepEqual(readTokens(join(dir(), "none.json")), {});
});

test("readEnv 는 빈 문자열을 없는 값으로 본다", () => {
  assert.equal(readEnv("X", { X: "" }), undefined);
  assert.equal(readEnv("X", { X: "v" }), "v");
});

test("writeTokensAtomic 은 없는 폴더도 만든다", () => {
  const p = join(dir(), "deep", "er", "t.json");
  writeTokensAtomic({ a: 1 }, p);
  assert.deepEqual(readTokens(p), { a: 1 });
});
