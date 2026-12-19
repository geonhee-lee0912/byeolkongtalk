-- 친구 초대 별 — 초대 코드 표와 초대 기록 표.
-- 설계: docs/superpowers/specs/2026-12-19-친구-초대-별-design.md (확정 12-19)
--
-- 두 표 모두 service_role 로만 접근한다. anon·authenticated 에는 권한을 주지 않는다.
-- 같은 마이그레이션에서 RLS 를 켜고 service_role GRANT 를 직접 쓴다(AGENTS.md 'DB 권한 기본값').
-- 시퀀스를 쓰지 않도록 기본키는 uuid 로 둔다.
-- users(id) FK 는 전부 ON DELETE CASCADE 또는 SET NULL — 탈퇴가 막히지 않게 한다.
--
-- 롤백: 표 2개 drop. 이 표를 쓰는 코드가 올라간 뒤엔 롤백하지 말 것(초대 기록이 사라진다).

-- ① 회원별 초대 코드 (회원당 1개, 8글자 · 회원 번호를 쓰지 않는다)
create table public.referral_codes (
  user_id uuid primary key references public.users(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);

-- ② 초대 기록. 친구(가입한 사람) 한 명당 한 줄 — invitee_user_id 유니크가 한 사람 한 번을 지킨다.
--    granted_at 이 비어 있으면 대기(아직 동의 전), 찍혀 있으면 별 지급 완료.
--    탈퇴로 양쪽 회원이 사라져도 줄은 남기고 해당 칸만 비운다(SET NULL).
create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  invitee_user_id uuid unique references public.users(id) on delete set null,
  inviter_user_id uuid references public.users(id) on delete set null,
  code text not null,
  created_at timestamptz not null default now(),
  granted_at timestamptz
);
-- 초대한 사람별 집계·조회
create index referrals_inviter_idx on public.referrals (inviter_user_id);

alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;

grant select, insert, update, delete on public.referral_codes to service_role;
grant select, insert, update, delete on public.referrals to service_role;
