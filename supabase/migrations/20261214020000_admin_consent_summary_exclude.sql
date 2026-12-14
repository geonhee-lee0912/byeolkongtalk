-- 어드민 동의 현황 집계에 어드민(운영자) 계정 빼기 인자를 더한다.
-- 왜: 대시보드 '신규 가입'은 어드민 계정을 빼고 센다. 옆의 '동의 완료'도 같은 기준이어야 하는데,
--     어드민 동의 기록을 앱으로 읽어 빼면 Max rows(1,000줄)에서 조용히 잘린다 → DB 안에서 뺀다.
-- 옛 2인자 함수는 지운다 — 기본값 있는 3인자와 같이 두면 2인자 호출이 모호해진다.
-- 기본값 '{}' 라 옛 호출(p_cutoff, p_versions 만)은 그대로 동작한다 → 코드보다 먼저 올려도 안전.
-- 읽기만 하는 함수. 롤백: 20261212000000 의 함수로 되돌린다.

drop function if exists public.admin_consent_summary(timestamptz, jsonb);

create or replace function public.admin_consent_summary(p_cutoff timestamptz, p_versions jsonb, p_exclude uuid[] default '{}')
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
    where u.id <> all(p_exclude)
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

revoke execute on function public.admin_consent_summary(timestamptz, jsonb, uuid[]) from public, anon, authenticated;
grant execute on function public.admin_consent_summary(timestamptz, jsonb, uuid[]) to service_role;
