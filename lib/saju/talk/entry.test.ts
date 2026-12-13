import { test } from "node:test";
import assert from "node:assert/strict";
import { readPendingSajuConcern, SAJU_CONCERN_KEY } from "./entry.ts";

const store = (v: string | null) => ({ getItem: (k: string) => (k === SAJU_CONCERN_KEY ? v : null) });

test("reads_valid_concern", () => {
  assert.equal(readPendingSajuConcern(store("love")), "love");
  assert.equal(readPendingSajuConcern(store("partner")), "partner");
});
test("rejects_unknown", () => {
  assert.equal(readPendingSajuConcern(store("money")), null);
});
test("missing_is_null", () => {
  assert.equal(readPendingSajuConcern(store(null)), null);
});
