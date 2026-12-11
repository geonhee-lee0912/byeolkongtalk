-- Meta 서버 전송(전환 API) 제외 회원 표.
-- 목적: 개인정보처리방침에 적은 "마이 > 1:1 문의나 이메일로 요청하면 그 회원에 대한 서버 전송을 멈춥니다"를 실제로 지키는 회원별 스위치.
-- 이 표에 있는 회원은 lib/meta-capi.ts 가 Meta 로 이벤트를 보내지 않는다(조회가 실패해도 보내지 않는다).
-- 어드민 화면은 없다. 요청이 오면 운영자가 SQL 로 넣는다:
--   insert into meta_capi_optouts(user_id) values ('<회원 번호>') on conflict do nothing;
-- 풀기: delete from meta_capi_optouts where user_id = '<회원 번호>';
--
-- 표는 service_role 로만 접근한다. anon·authenticated 에는 권한을 주지 않는다.
-- 같은 마이그레이션에서 RLS 를 켜고 service_role GRANT 를 직접 쓴다(AGENTS.md 'DB 권한 기본값').
-- users(id) FK 는 ON DELETE CASCADE — 탈퇴하면 이 기록도 함께 지운다.
--
-- 롤백: 표 drop. 코드가 올라간 뒤 롤백하면 제외 회원에게 다시 전송이 시작된다 — 코드부터 되돌릴 것.

create table public.meta_capi_optouts (
  user_id uuid primary key references public.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.meta_capi_optouts enable row level security;

revoke all on public.meta_capi_optouts from public, anon, authenticated;
grant select, insert, update, delete on public.meta_capi_optouts to service_role;
