// '앱 처음 연 기기' 집계 함수의 정적 검사 — SQL 은 여기서 실행하지 않으니, 빠뜨리면 숫자가 조용히 틀리는 줄
// (처음 본 때만 세기·어드민 기기 빼기·권한 회수)을 글자로 잠근다. 운영자 12-19 요청, HANDOFF '목표' 참고.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(
  new URL("../../supabase/migrations/20261220000000_admin_app_first_opens.sql", import.meta.url),
  "utf8",
).replace(/\r\n/g, "\n");

test("함수 모양 — admin_app_install_clicks 처럼 한 창씩, SECURITY DEFINER + search_path, 열 ios·android·total", () => {
  assert.match(sql, /create or replace function admin_app_first_opens\(\s*p_since timestamptz, p_until timestamptz, p_exclude uuid\[\]\s*\)/i);
  assert.match(sql, /returns table \(\s*ios bigint, android bigint, total bigint\s*\)/i);
  assert.match(sql, /security definer set search_path = public/i);
});

test("기기 = 앱 방문의 브라우저 ID, 창 안에서 처음 보인 것만 — 창 전에 앱 방문이 있으면 빠진다", () => {
  assert.match(sql, /v\.browser_env = 'app'/);
  assert.match(sql, /v\.anon_id is not null/i);
  assert.match(
    sql,
    /not exists \(\s*select 1 from page_views b\s+where b\.anon_id = c\.anon_id and b\.browser_env = 'app' and b\.created_at < p_since\s*\)/i,
  );
});

test("어드민이 한 번이라도 로그인한 기기는 뺀다 — 비로그인 기기는 그대로 센다", () => {
  assert.match(
    sql,
    /not exists \(\s*select 1 from page_views a\s+where a\.anon_id = c\.anon_id and a\.user_id = any\(ex\.ids\)\s*\)/i,
  );
});

test("권한 — PUBLIC·anon·authenticated 회수, service_role 만", () => {
  assert.match(sql, /revoke execute on function admin_app_first_opens\(timestamptz, timestamptz, uuid\[\]\) from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function admin_app_first_opens\(timestamptz, timestamptz, uuid\[\]\) to service_role/i);
  assert.doesNotMatch(sql, /to (anon|authenticated)/i);
});
