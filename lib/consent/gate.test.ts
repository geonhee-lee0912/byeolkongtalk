import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeMissing, getMissingConsents, recordConsents } from "./gate";
import { CONSENT_VERSIONS, CONSENT_EFFECTIVE_AT, BULK_CLEANUP_AT, type ConsentItem } from "./versions";

const AFTER = new Date(CONSENT_EFFECTIVE_AT.getTime() + 60_000);
const BEFORE = new Date(CONSENT_EFFECTIVE_AT.getTime() - 60_000);
const ITEMS: ConsentItem[] = ["age14", "terms", "sensitive"];
type Rec = { item: ConsentItem; version: string; action: "granted" | "refused"; created_at?: string };

const all = (action: "granted" | "refused", versions: Record<ConsentItem, string>): Rec[] =>
  ITEMS.map((item) => ({ item, version: versions[item], action }));

test("기록 없음 → 필수 3개 전부 미동의", () => assert.deepEqual(computeMissing([], AFTER), ["age14", "terms", "sensitive"]));
test("현재 버전 동의 → 없음", () => assert.deepEqual(computeMissing(all("granted", CONSENT_VERSIONS), AFTER), []));
test("옛 버전 동의 → 그 항목 미동의", () => {
  const withOldTerms = all("granted", { ...CONSENT_VERSIONS, terms: "2020-01-01" });
  assert.deepEqual(computeMissing(withOldTerms, AFTER), ["terms"]);
});
test("동의 뒤 거부가 최신 → 미동의", () => {
  const recs: Rec[] = [
    ...all("granted", CONSENT_VERSIONS),
    { item: "sensitive", version: CONSENT_VERSIONS.sensitive, action: "refused" },
  ];
  assert.deepEqual(computeMissing(recs, AFTER), ["sensitive"]);
});
test("시행 전 → 없음", () => assert.deepEqual(computeMissing([], BEFORE), []));
test("순서가 뒤섞여도 created_at 이 가장 늦은 기록이 이긴다", () => {
  const recs: Rec[] = [
    { item: "age14", version: CONSENT_VERSIONS.age14, action: "refused", created_at: "2026-12-12T00:00:02Z" },
    { item: "age14", version: CONSENT_VERSIONS.age14, action: "granted", created_at: "2026-12-12T00:00:01Z" },
    { item: "terms", version: CONSENT_VERSIONS.terms, action: "granted", created_at: "2026-12-12T00:00:01Z" },
    { item: "terms", version: CONSENT_VERSIONS.terms, action: "refused", created_at: "2026-12-12T00:00:00Z" },
    { item: "sensitive", version: CONSENT_VERSIONS.sensitive, action: "granted", created_at: "2026-12-12T00:00:00Z" },
  ];
  assert.deepEqual(computeMissing(recs, AFTER), ["age14"]);
});
test("BULK_CLEANUP_AT 은 시행 3개월 뒤", () => {
  assert.equal(BULK_CLEANUP_AT.getTime() > CONSENT_EFFECTIVE_AT.getTime(), true);
  const d = new Date(CONSENT_EFFECTIVE_AT);
  d.setMonth(d.getMonth() + 3);
  assert.equal(BULK_CLEANUP_AT.getTime(), d.getTime());
});

function fakeDb(result: { data: unknown; error: unknown }) {
  const calls: { table?: string; cols?: string; eq?: [string, unknown]; in?: [string, unknown[]]; inserted?: unknown[] } = {};
  const q = {
    select(cols: string) { calls.cols = cols; return q; },
    eq(c: string, v: unknown) { calls.eq = [c, v]; return q; },
    in(c: string, v: unknown[]) { calls.in = [c, v]; return Promise.resolve(result); },
    insert(rows: unknown[]) { calls.inserted = rows; return Promise.resolve(result); },
  };
  const db = { from(t: string) { calls.table = t; return q; } };
  return { db: db as unknown as SupabaseClient, calls };
}

test("getMissingConsents: user_consents 를 읽어 계산한다", async () => {
  const { db, calls } = fakeDb({ data: all("granted", CONSENT_VERSIONS).slice(0, 2), error: null });
  assert.deepEqual(await getMissingConsents(db, "u1", AFTER), ["sensitive"]);
  assert.equal(calls.table, "user_consents");
  assert.deepEqual(calls.eq, ["user_id", "u1"]);
  assert.deepEqual(calls.in, ["item", ITEMS]);
});
test("getMissingConsents: DB 오류는 던진다", async () => {
  const { db } = fakeDb({ data: null, error: { message: "boom" } });
  await assert.rejects(() => getMissingConsents(db, "u1", AFTER), /boom/);
});
test("recordConsents: 한 번의 insert 로 항목별 현재 버전을 쓴다", async () => {
  const { db, calls } = fakeDb({ data: null, error: null });
  await recordConsents(db, "u1", ["age14", "terms"], "granted", { screen: "gate", platform: "web" });
  assert.deepEqual(calls.inserted, [
    { user_id: "u1", item: "age14", version: CONSENT_VERSIONS.age14, action: "granted", screen: "gate", platform: "web" },
    { user_id: "u1", item: "terms", version: CONSENT_VERSIONS.terms, action: "granted", screen: "gate", platform: "web" },
  ]);
});
test("recordConsents: 빈 목록은 아무것도 안 한다", async () => {
  const { db, calls } = fakeDb({ data: null, error: null });
  await recordConsents(db, "u1", [], "granted", { screen: "gate", platform: "web" });
  assert.equal(calls.table, undefined);
});
test("recordConsents: DB 오류는 던진다", async () => {
  const { db } = fakeDb({ data: null, error: { message: "nope" } });
  await assert.rejects(() => recordConsents(db, "u1", ["terms"], "refused", { screen: "gate", platform: "ios" }), /nope/);
});
