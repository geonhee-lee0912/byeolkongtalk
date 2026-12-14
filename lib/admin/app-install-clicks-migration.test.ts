// '앱 받기' 누른 사람 집계 함수의 정적 검사 — SQL 은 여기서 실행하지 않으니, 빠뜨리면 사고인 줄
// (권한 회수·사람 키·비로그인 행 보존)을 글자로 잠근다. 설계 docs/superpowers/specs/2026-12-14-웹-앱받기-배너-design.md 4-6
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(
  new URL("../../supabase/migrations/20261214060000_admin_app_install_clicks.sql", import.meta.url),
  "utf8",
).replace(/\r\n/g, "\n");

test("함수 모양 — admin_platform_summary 처럼 한 창씩, SECURITY DEFINER + search_path", () => {
  assert.match(sql, /create or replace function admin_app_install_clicks\(\s*p_since timestamptz, p_until timestamptz, p_exclude uuid\[\]\s*\)/i);
  assert.match(sql, /security definer set search_path = public/i);
  assert.match(sql, /event = 'app_install_clicked'/);
});

test("사람 = 브라우저 단위, 비로그인 행은 제외 조건에서 빠지지 않는다", () => {
  assert.match(sql, /coalesce\(e\.anon_id, e\.user_id::text\)/i);
  assert.match(sql, /\(e\.user_id is null or e\.user_id <> all\(ex\.ids\)\)/i);
});

test("권한 — PUBLIC·anon·authenticated 회수, service_role 만", () => {
  assert.match(sql, /revoke execute on function admin_app_install_clicks\(timestamptz, timestamptz, uuid\[\]\) from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function admin_app_install_clicks\(timestamptz, timestamptz, uuid\[\]\) to service_role/i);
  assert.doesNotMatch(sql, /to (anon|authenticated)/i);
});
