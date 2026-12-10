-- 동의 게이트 — 동의 기록 표와 대화 정리 표시 표.
-- 설계: 동의 화면·약관 점검 설계(claude/consent-terms). 만 14세·이용약관·민감정보 수집 동의(필수 3항목)를 회원별로 남긴다.
-- 광고성 정보 동의는 기존 ad_consents 로만 기록하고 여기에 넣지 않는다.
--
-- 표는 전부 service_role 로만 접근한다. anon·authenticated 에는 권한을 주지 않는다.
-- 같은 마이그레이션에서 RLS 를 켜고 service_role GRANT 를 직접 쓴다(AGENTS.md 'DB 권한 기본값').
-- users(id) FK 는 전부 ON DELETE CASCADE — 탈퇴하면 동의 기록도 함께 지운다.
--
-- 롤백: 표 2개 drop. 이 표를 쓰는 코드가 올라간 뒤 롤백하면 동의 기록이 사라진다 — 그 뒤엔 롤백하지 말 것.

-- ① 동의·거부 기록. 항목·약관 버전·화면·플랫폼을 그때 그대로 남긴다(append-only)
create table public.user_consents (
  id bigserial primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  item text not null check (item in ('age14','terms','sensitive')),
  version text not null,
  action text not null check (action in ('granted','refused')),
  screen text not null,
  platform text not null check (platform in ('web','ios','android')),
  created_at timestamptz not null default now()
);
-- 회원·항목별 최신 기록 찾기
create index user_consents_user_item_idx on public.user_consents (user_id, item, created_at desc);

-- ② 미동의 회원의 대화 삭제를 한 번만 하기 위한 표시(refused = 동의 없이 나간 신규, bulk = 시행일 뒤 일괄)
create table public.consent_cleanups (
  user_id uuid primary key references public.users(id) on delete cascade,
  kind text not null check (kind in ('refused','bulk')),
  done_at timestamptz not null default now()
);

alter table public.user_consents enable row level security;
alter table public.consent_cleanups enable row level security;

grant select, insert, update, delete on public.user_consents to service_role;
grant select, insert, update, delete on public.consent_cleanups to service_role;
grant usage, select, update on sequence public.user_consents_id_seq to service_role;
