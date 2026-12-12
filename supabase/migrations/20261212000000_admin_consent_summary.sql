-- 어드민 동의 현황 집계 — 기존 회원(시행 전 가입)·신규 회원(시행 뒤 가입)별 동의 숫자.
-- 설계: docs/superpowers/specs/2026-12-12-어드민-동의-현황-design.md
--
-- 왜 함수인가: 회원이 1,000명을 넘으면 PostgREST 가 줄을 조용히 자른다(Max rows). DB 안에서 센다.
-- 필수 3개(age14·terms·sensitive)는 회원·항목별 최신 기록만 본다.
--   동의 = 최신이 granted 이고 버전이 p_versions 의 그 항목 값 / 거부 = 최신이 refused.
-- 광고는 ad_consents.status(granted 동의 · withdrawn 철회 · 행 없음 = 안 함).
-- ⚠️ 본문 별칭은 RETURNS TABLE 의 OUT 이름과 겹치지 않게(본문 스코프에 OUT 파라미터가 보인다).
--
-- 읽기만 하는 함수. 롤백: drop function.

create or replace function public.admin_consent_summary(p_cutoff timestamptz, p_versions jsonb)
returns table (
  cohort text,
  members bigint,
  all_granted bigint,
  age14_granted bigint,
  terms_granted bigint,
  sensitive_granted bigint,
  sensitive_refused bigint,
  ad_granted bigint,
  ad_withdrawn bigint
)
language sql stable security definer set search_path = public as $$
  with latest as (
    select distinct on (c.user_id, c.item) c.user_id as uid, c.item as itm, c.action as act, c.version as ver
    from user_consents c
    order by c.user_id, c.item, c.created_at desc, c.id desc
  ), per_user as (
    select
      u.id as uid,
      case when u.created_at < p_cutoff then 'existing' else 'new' end as grp,
      coalesce(bool_or(l.itm = 'age14' and l.act = 'granted' and l.ver = p_versions ->> 'age14'), false) as age14_ok,
      coalesce(bool_or(l.itm = 'terms' and l.act = 'granted' and l.ver = p_versions ->> 'terms'), false) as terms_ok,
      coalesce(bool_or(l.itm = 'sensitive' and l.act = 'granted' and l.ver = p_versions ->> 'sensitive'), false) as sens_ok,
      coalesce(bool_or(l.itm = 'sensitive' and l.act = 'refused'), false) as sens_no
    from users u
    left join latest l on l.uid = u.id
    group by u.id, u.created_at
  )
  select
    p.grp,
    count(*)::bigint,
    count(*) filter (where p.age14_ok and p.terms_ok and p.sens_ok)::bigint,
    count(*) filter (where p.age14_ok)::bigint,
    count(*) filter (where p.terms_ok)::bigint,
    count(*) filter (where p.sens_ok)::bigint,
    count(*) filter (where p.sens_no)::bigint,
    count(*) filter (where a.status = 'granted')::bigint,
    count(*) filter (where a.status = 'withdrawn')::bigint
  from per_user p
  left join ad_consents a on a.user_id = p.uid
  group by p.grp
$$;

revoke execute on function public.admin_consent_summary(timestamptz, jsonb) from public, anon, authenticated;
grant execute on function public.admin_consent_summary(timestamptz, jsonb) to service_role;
