import { test } from "node:test";
import assert from "node:assert/strict";
import { readPendingSajuConcern, sajuYearTitle, SAJU_CONCERN_KEY } from "./entry.ts";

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

test("year_title_december_uses_next_year", () => {
  assert.equal(sajuYearTitle(new Date("2026-11-30T15:00:00Z")), "2027년 흐름");
});
test("year_title_late_january_back_to_default", () => {
  assert.equal(sajuYearTitle(new Date("2027-01-31T15:00:00Z")), "올해·내년 흐름");
});
test("year_title_january_and_june", () => {
  assert.equal(sajuYearTitle(new Date("2027-01-10T03:00:00Z")), "2027년 흐름");
  assert.equal(sajuYearTitle(new Date("2027-06-15T03:00:00Z")), "올해·내년 흐름");
});
