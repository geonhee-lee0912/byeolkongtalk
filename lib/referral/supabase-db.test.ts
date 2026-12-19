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

test("inviterSummary: star_transactions 의 referral_inviter 를 센다", async () => {
  const f = makeFake({ star_transactions: { data: [{ amount: 10 }, { amount: 10 }], count: 2 } });
  assert.deepEqual(await f.db.inviterSummary("A"), { invitedCount: 2, starsEarned: 20 });
  assert.deepEqual(f.calls("star_transactions"), [
    ["select", "amount", { count: "exact" }],
    ["eq", "user_id", "A"],
    ["eq", "source", "referral_inviter"],
    ["limit", 1000],
  ]);
  assert.deepEqual(await makeFake({ star_transactions: { data: [], count: null } }).db.inviterSummary("A"), {
    invitedCount: 0,
    starsEarned: 0,
  });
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
