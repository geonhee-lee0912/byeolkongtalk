// 친구 초대 별 마이그레이션의 정적 검사 — SQL 은 여기서 실행하지 않으니, 빠뜨리면 사고인 줄(RLS·GRANT·FK 삭제 규칙)을 글자로 잠근다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../../supabase/migrations/20261219000000_referrals.sql", import.meta.url), "utf8")
  .replace(/\r\n/g, "\n")
  .toLowerCase();

test("두 표를 만들고 RLS 를 켠다", () => {
  assert.match(sql, /create table public\.referral_codes/);
  assert.match(sql, /create table public\.referrals/);
  assert.match(sql, /alter table public\.referral_codes enable row level security/);
  assert.match(sql, /alter table public\.referrals enable row level security/);
});

test("service_role 에만 직접 GRANT, anon·authenticated 에는 아무것도 안 준다", () => {
  assert.match(sql, /grant select, insert, update, delete on public\.referral_codes to service_role/);
  assert.match(sql, /grant select, insert, update, delete on public\.referrals to service_role/);
  assert.doesNotMatch(sql, /to (anon|authenticated)/);
});

test("users FK 는 코드 표 cascade · 초대 기록 양쪽 set null", () => {
  assert.match(sql, /user_id uuid primary key references public\.users\(id\) on delete cascade/);
  assert.match(sql, /invitee_user_id uuid unique references public\.users\(id\) on delete set null/);
  assert.match(sql, /inviter_user_id uuid references public\.users\(id\) on delete set null/);
});
