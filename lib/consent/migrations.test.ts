// 동의 게이트 마이그레이션 2개의 정적 검사 — SQL 은 여기서 실행하지 않으니, 빠뜨리면 사고인 줄(RLS·GRANT·REVOKE·CHECK 목록·보관 기간)을 글자로 잠근다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f: string) => readFileSync(new URL(`../../supabase/migrations/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const consents = read("20261211000000_user_consents.sql");
const retention = read("20261211000100_consent_retention.sql");

test("user_consents: RLS·service_role GRANT·시퀀스 GRANT·탈퇴 CASCADE", () => {
  assert.match(consents, /create table public\.user_consents/i);
  assert.match(consents, /alter table public\.user_consents enable row level security/i);
  assert.match(consents, /grant select, insert, update, delete on public\.user_consents to service_role/i);
  assert.match(consents, /grant usage, select, update on sequence public\.user_consents_id_seq to service_role/i);
  assert.match(consents, /references public\.users\(id\) on delete cascade/i);
  assert.match(consents, /\(user_id, item, created_at desc\)/i);
});

test("consent_cleanups: RLS·service_role GRANT·탈퇴 CASCADE(시퀀스 없음)", () => {
  assert.match(consents, /create table public\.consent_cleanups/i);
  assert.match(consents, /alter table public\.consent_cleanups enable row level security/i);
  assert.match(consents, /grant select, insert, update, delete on public\.consent_cleanups to service_role/i);
  assert.doesNotMatch(consents, /consent_cleanups_id_seq/);
  assert.match(consents, /user_id uuid primary key references public\.users\(id\) on delete cascade/i);
  assert.match(consents, /kind in \('refused','bulk'\)/);
});

test("user_consents 의 항목 CHECK 는 age14·terms·sensitive 만", () => {
  const m = consents.match(/item text not null check \(item in \(([^)]*)\)\)/i);
  assert.ok(m, "item CHECK 를 찾지 못함");
  const items = m[1].split(",").map((s) => s.trim().replace(/'/g, ""));
  assert.deepEqual(items, ["age14", "terms", "sensitive"]);
});

test("anon·authenticated 에는 권한을 주지 않는다", () => {
  assert.doesNotMatch(consents, /to (anon|authenticated)/i);
  assert.doesNotMatch(retention, /grant [^;]* to (anon|authenticated)/i);
});

test("'consent_screen' 은 CHECK 와 함수 허용 목록 둘 다에", () => {
  const check = retention.match(/ad_consent_events_source_check[\s\S]*?\)\);/i);
  assert.ok(check && check[0].includes("'consent_screen'"), "CHECK 에 없음");
  const fn = retention.match(/function public\.push_set_ad_consent[\s\S]*?\n\$\$;/i);
  assert.ok(fn && fn[0].includes("'consent_screen'"), "함수 허용 목록에 없음");
});

test("위기 기록 FK 는 탈퇴 CASCADE", () => {
  assert.match(retention, /sensitive_alerts_user_id_fkey[\s\S]*?on delete cascade/i);
});

test("purge: 보너스·탈퇴 해시는 3년, 나머지 1년 기준은 그대로", () => {
  assert.match(retention, /v_three_years_ago timestamptz := now\(\) - interval '3 years'/);
  assert.match(retention, /interval '1 year'/);
  assert.match(retention, /c\.claimed_at < v_three_years_ago/);
  assert.match(retention, /w\.withdrawn_at >= v_three_years_ago/);
  assert.match(retention, /w\.withdrawn_at < v_three_years_ago/);
  assert.match(retention, /s\.created_at < v_year_ago/);
});

test("교체한 함수마다 REVOKE ALL 이 뒤따른다", () => {
  for (const sql of [consents, retention]) {
    const fns = [...sql.matchAll(/create or replace function (public\.\w+)\(/gi)].map((m) => m[1]);
    for (const f of fns) {
      assert.ok(new RegExp("revoke (all|execute) on function " + f.replace(".", "[.]") + "[(]", "i").test(sql), `${f} REVOKE 없음`);
      assert.ok(new RegExp("grant execute on function " + f.replace(".", "[.]") + "[(][^)]*[)] to service_role", "i").test(sql), `${f} GRANT 없음`);
    }
  }
  assert.equal([...retention.matchAll(/create or replace function/gi)].length, 2);
});

test("meta_capi_optouts: RLS·REVOKE·service_role GRANT·탈퇴 CASCADE, anon·authenticated 권한 없음", () => {
  const optouts = read("20261211000200_meta_capi_optouts.sql");
  assert.match(optouts, /create table public\.meta_capi_optouts/i);
  assert.match(optouts, /alter table public\.meta_capi_optouts enable row level security/i);
  assert.match(optouts, /revoke all on public\.meta_capi_optouts from public, anon, authenticated/i);
  assert.match(optouts, /grant select, insert, update, delete on public\.meta_capi_optouts to service_role/i);
  assert.match(optouts, /user_id uuid primary key references public\.users\(id\) on delete cascade/i);
  assert.doesNotMatch(optouts, /grant [^;]* to (anon|authenticated)/i);
});

test("purge_star_maps: 앞 정의에 star_maps 칸만 더했다(반환 키·본문 동일·REVOKE/GRANT)", () => {
  const next = read("20261211000300_purge_star_maps.sql");
  const body = (sql: string) => sql.slice(sql.indexOf("create or replace function public.purge_expired_records"));
  const prev = body(retention);
  const cur = body(next);
  const keys = (sql: string) => [...sql.matchAll(/^\s+'(\w+)', /gm)].map((m) => m[1]);
  const prevKeys = keys(prev);
  assert.ok(prevKeys.length >= 11);
  assert.deepEqual(keys(cur), [...prevKeys, "star_maps"]);
  // 새 변수 줄·새 블록·새 반환 키를 빼면 앞 정의와 글자 그대로 같다
  const stripped = cur
    .replace("  v_star_maps bigint;\n", "")
    .replace(/  -- 인연 별자리:[\s\S]*?select count\(\*\) into v_star_maps from expired;\n\n/, "")
    .replace("    'admin_action_ids', v_admin_actions,\n    'star_maps', v_star_maps\n", "    'admin_action_ids', v_admin_actions\n");
  assert.equal(stripped, prev);
  assert.match(next, /revoke execute on function public\.purge_expired_records\(boolean\) from public, anon, authenticated/);
  assert.match(next, /grant execute on function public\.purge_expired_records\(boolean\) to service_role/);
  assert.match(next, /delete from public\.star_maps m using expired e where v_execute and m\.id = e\.id/);
  assert.match(next, /< v_year_ago/);
});

test("admin_consent_summary: 읽기 함수·service_role 만 실행·항목별 최신 기록", () => {
  const f = read("20261212000000_admin_consent_summary.sql");
  assert.match(f, /create or replace function public\.admin_consent_summary\(p_cutoff timestamptz, p_versions jsonb\)/);
  assert.match(f, /language sql stable security definer set search_path = public/);
  assert.match(f, /distinct on \(c\.user_id, c\.item\)/);
  assert.match(f, /order by c\.user_id, c\.item, c\.created_at desc, c\.id desc/);
  assert.match(f, /revoke execute on function public\.admin_consent_summary\(timestamptz, jsonb\) from public, anon, authenticated/);
  assert.match(f, /grant execute on function public\.admin_consent_summary\(timestamptz, jsonb\) to service_role/);
  assert.doesNotMatch(f, /\b(insert|update|delete)\b/i);
});

test("admin_consent_summary 어드민 빼기: 옛 2인자 지우고 기본값 있는 3인자·service_role 만", () => {
  const f = read("20261214020000_admin_consent_summary_exclude.sql");
  assert.match(f, /drop function if exists public\.admin_consent_summary\(timestamptz, jsonb\);/);
  assert.match(f, /public\.admin_consent_summary\(p_cutoff timestamptz, p_versions jsonb, p_exclude uuid\[\] default '\{\}'\)/);
  assert.match(f, /where u\.id <> all\(p_exclude\)/);
  assert.match(f, /language sql stable security definer set search_path = public/);
  assert.match(f, /revoke execute on function public\.admin_consent_summary\(timestamptz, jsonb, uuid\[\]\) from public, anon, authenticated/);
  assert.match(f, /grant execute on function public\.admin_consent_summary\(timestamptz, jsonb, uuid\[\]\) to service_role/);
});

test("account_withdrawals.source: 비워도 되는 칸·값 세 가지만", () => {
  const f = read("20261214030000_account_withdrawals_source.sql");
  assert.match(f, /alter table account_withdrawals\s+add column if not exists source text/);
  assert.match(f, /check \(source is null or source in \('mypage', 'consent_gate', 'consent_cleanup'\)\)/);
  assert.doesNotMatch(f, /not null/i);
});
