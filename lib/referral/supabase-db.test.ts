// 친구 초대 ReferralDb 의 Supabase 구현 — 쿼리 체인을 기록하는 작은 가짜 클라이언트로 잠근다(네트워크 안 씀).
import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseReferralDb } from "./supabase-db.ts";

type Result = { data?: unknown; error?: { code?: string; message?: string; details?: string } | null; count?: number | null };
type Call = unknown[];

function makeFake(results: Record<string, Result>) {
  const log: Record<string, Call[]> = {};
  const client = {
    from(table: string) {
      const calls = (log[table] ??= []);
      const res = results[table] ?? { data: null, error: null };
      const q: Record<string, unknown> = {};
      for (const m of ["select", "insert", "update", "eq", "is", "limit"]) {
        q[m] = (...args: unknown[]) => {
          calls.push([m, ...args]);
          return q;
        };
      }
      q.maybeSingle = () => {
        calls.push(["maybeSingle"]);
        return Promise.resolve({ data: res.data ?? null, error: res.error ?? null, count: res.count ?? null });
      };
      // 체인 끝에서 await 하면 결과가 나온다(insert·update·limit)
      q.then = (ok: (v: unknown) => unknown, ng: (e: unknown) => unknown) =>
        Promise.resolve({ data: res.data ?? null, error: res.error ?? null, count: res.count ?? null }).then(ok, ng);
      return q;
    },
  };
  return { db: supabaseReferralDb(client as unknown as SupabaseClient), calls: (t: string) => log[t] ?? [] };
}

test("insertPending: 23505 면 exists, 다른 오류는 throw", async () => {
  const args = { inviteeUserId: "B", inviterUserId: "A", code: "abcd2345" };
  assert.equal(await makeFake({ referrals: {} }).db.insertPending(args), "inserted");
  assert.equal(await makeFake({ referrals: { error: { code: "23505" } } }).db.insertPending(args), "exists");
  await assert.rejects(makeFake({ referrals: { error: { code: "XX000", message: "boom" } } }).db.insertPending(args));
  // 원문 details(회원 번호가 실린다)는 던지는 오류에 안 실린다 — error_logs 는 탈퇴 뒤에도 남는다
  const leaky = { code: "23503", message: "fk", details: "Key (inviter_user_id)=(9f8e7d6c-0000-4000-8000-aaaaaaaaaaaa) is not present" };
  await assert.rejects(makeFake({ referrals: { error: leaky } }).db.insertPending(args), (e: Error) => {
    assert.ok(e.message.includes("23503"));
    assert.ok(!e.message.includes("9f8e7d6c"));
    return true;
  });
  const f = makeFake({ referrals: {} });
  await f.db.insertPending(args);
  assert.deepEqual(f.calls("referrals"), [["insert", { invitee_user_id: "B", inviter_user_id: "A", code: "abcd2345" }]]);
});

test("insertCode: 23505 면 taken, 다른 오류는 throw", async () => {
  assert.equal(await makeFake({ referral_codes: {} }).db.insertCode("A", "abcd2345"), "inserted");
  assert.equal(await makeFake({ referral_codes: { error: { code: "23505" } } }).db.insertCode("A", "abcd2345"), "taken");
  await assert.rejects(makeFake({ referral_codes: { error: { code: "XX000" } } }).db.insertCode("A", "abcd2345"));
});

test("markGranted 는 granted_at 이 null 인 줄만 고친다", async () => {
  const f = makeFake({ referrals: {} });
  await f.db.markGranted("B");
  const c = f.calls("referrals");
  assert.equal(c.length, 3);
  assert.equal(c[0][0], "update");
  const patch = c[0][1] as { granted_at: string };
  assert.equal(new Date(patch.granted_at).toISOString(), patch.granted_at);
  assert.deepEqual(c.slice(1), [["eq", "invitee_user_id", "B"], ["is", "granted_at", null]]);
  await assert.rejects(makeFake({ referrals: { error: { code: "XX000" } } }).db.markGranted("B"));
});

// star_transactions 만 흉내 — order·range 를 지키고, 더 달라고 해도 서버 Max rows(cap) 행까지만 준다(Supabase 가 조용히 자르는 것)
function makePagedFake(rows: { id: string; amount: number }[], cap = 1000, error: Result["error"] = null) {
  const calls: Call[] = [];
  const client = {
    from(table: string) {
      assert.equal(table, "star_transactions");
      let start = 0;
      let end = Number.POSITIVE_INFINITY;
      let ordered = false;
      const q: Record<string, unknown> = {};
      for (const m of ["select", "eq"]) {
        q[m] = (...args: unknown[]) => {
          calls.push([m, ...args]);
          return q;
        };
      }
      q.order = (...args: unknown[]) => {
        calls.push(["order", ...args]);
        ordered = true;
        return q;
      };
      q.range = (a: number, b: number) => {
        calls.push(["range", a, b]);
        start = a;
        end = b;
        return q;
      };
      q.then = (ok: (v: unknown) => unknown, ng: (e: unknown) => unknown) => {
        const sorted = ordered ? [...rows].sort((x, y) => x.id.localeCompare(y.id)) : rows;
        const page = sorted.slice(start, Math.min(end + 1, start + cap)).map((r) => ({ amount: r.amount }));
        return Promise.resolve({ data: error ? null : page, error, status: error ? 500 : 200 }).then(ok, ng);
      };
      return q;
    },
  };
  return { db: supabaseReferralDb(client as unknown as SupabaseClient), calls };
}

const txRows = (n: number, amountOf: (i: number) => number) =>
  Array.from({ length: n }, (_, i) => ({ id: `t${String(i).padStart(5, "0")}`, amount: amountOf(i) }));

test("inviterSummary: Max rows(1,000)를 넘어도 끝까지 넘겨 더한다 — 1,001건이면 1,001건 전부", async () => {
  const f = makePagedFake(txRows(1001, () => 50));
  assert.deepEqual(await f.db.inviterSummary("A"), { invitedCount: 1001, starsEarned: 50050 });
  assert.deepEqual(f.calls.slice(0, 5), [
    ["select", "amount"],
    ["eq", "user_id", "A"],
    ["eq", "source", "referral_inviter"],
    ["order", "id"],
    ["range", 0, 999],
  ]);
  // 받은 만큼 넘기고, 빈 쪽이 나오면 멈춘다
  assert.deepEqual(
    f.calls.filter((c) => c[0] === "range"),
    [["range", 0, 999], ["range", 1000, 1999], ["range", 1001, 2000]],
  );
});

test("inviterSummary: 서버 상한이 한 번에 달라는 수보다 작아도 빠짐없이 더한다", async () => {
  const f = makePagedFake(txRows(650, (i) => (i % 2 ? 50 : 10)), 300);
  assert.deepEqual(await f.db.inviterSummary("A"), { invitedCount: 650, starsEarned: 325 * 50 + 325 * 10 });
});

test("inviterSummary: 없으면 0 · 오류는 throw", async () => {
  const empty = makePagedFake([]);
  assert.deepEqual(await empty.db.inviterSummary("A"), { invitedCount: 0, starsEarned: 0 });
  assert.equal(empty.calls.filter((c) => c[0] === "range").length, 1);
  await assert.rejects(makePagedFake(txRows(3, () => 50), 1000, { code: "XX000" }).db.inviterSummary("A"));
});

test("findByInvitee: 행을 ReferralRow 로, 없으면 null", async () => {
  const row = { id: "R-1", inviter_user_id: "A", code: "abcd2345", granted_at: "2026-12-19T00:00:00.000Z" };
  assert.deepEqual(await makeFake({ referrals: { data: row } }).db.findByInvitee("B"), {
    id: "R-1",
    inviterUserId: "A",
    code: "abcd2345",
    grantedAt: "2026-12-19T00:00:00.000Z",
  });
  assert.equal(await makeFake({ referrals: { data: null } }).db.findByInvitee("B"), null);
});

test("findInviterByCode · getCode: 값 또는 null", async () => {
  assert.equal(await makeFake({ referral_codes: { data: { user_id: "A" } } }).db.findInviterByCode("abcd2345"), "A");
  assert.equal(await makeFake({ referral_codes: { data: null } }).db.findInviterByCode("abcd2345"), null);
  assert.equal(await makeFake({ referral_codes: { data: { code: "abcd2345" } } }).db.getCode("A"), "abcd2345");
  assert.equal(await makeFake({ referral_codes: { data: null } }).db.getCode("A"), null);
});
