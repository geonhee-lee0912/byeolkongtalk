-- 친구 초대 어드민 — 집계 함수 6개. 읽기만 하고 service_role 만 부른다.
-- 설계: docs/superpowers/specs/2026-12-19-친구-초대-어드민-design.md '숫자 정의'.
-- 표: referrals · referral_codes(20261219000000) · page_views · ui_events · star_transactions · payments · readings ·
--     user_consents · users. 앱은 이 함수 결과만 읽는다(원본 행을 앱으로 끌어오지 않는다 — Max rows 함정).
--
-- 숫자 정의
--   링크 연 사람(link_openers)  page_views 의 path 가 '/invite/' 로 시작하는 행(left(path, 8) — LIKE 의 '_' 함정을 피한다).
--       봇 행(is_bot)은 다른 page_views 집계처럼 뺀다. 사람 = coalesce(anon_id, user_id::text) 중복 없이.
--       링크 주인이 로그인한 채 자기 링크를 연 행은 뺀다(referral_codes.code = substr(path, 9) 이고 user_id 가 같음).
--       로그아웃 상태로 연 건 못 가린다 — 단 링크 주인이 p_exclude 면 누가(비로그인 포함) 연 방문이든 뺀다
--       (어드민이 시크릿 창에서 자기 링크를 시험해도 숫자가 늘지 않게).
--   공유 누른 사람(sharers)  ui_events.event = 'invite_share_clicked', 사람 셈은 위와 같다.
--   초대 가입(signups) · 별 받음(granted)  referrals.created_at · granted_at 이 기간 안.
--   나간 별  star_transactions.created_at 이 기간 안.
--       친구 몫(invitee_stars)       source = 'referral_invitee' 이고 user_id = 친구.
--       초대한 사람 몫(inviter_stars) source = 'referral_inviter' 이고 payment_id = 'referral_inviter:' || 초대 id.
--   결제(payers · paid_won)  payments.status = 'completed', user_id 가 초대로 온 친구, created_at 이 기간 안. 사람 수 · 원 합.
--   막힌 초대(admin_referral_stuck)  granted_at 이 비었고 친구가 있고, 친구의 필수 3항목(age14 · terms · sensitive)마다
--       가장 최근 기록(created_at desc, id desc)이 현재 판(p_versions) granted. 별 지급 판정 computeMissing(lib/consent/gate.ts) ·
--       admin_consent_summary(20261214020000)와 같은 규칙('필수 항목마다 최신 기록이 현재 판 granted')이다.
--       computeMissing 의 시행일 전 지름길(시행 전엔 미동의 없음)은 옮기지 않았다 — 시행일(2026-12-14)이 이미 지났다.
--
-- 어드민 제외(p_exclude)
--   한 초대는 초대한 사람이나 친구 중 하나라도 목록에 있으면 모든 숫자에서 뺀다.
--   NULL 이 될 수 있는 열(탈퇴로 비운 초대 양쪽 · 비로그인 방문의 user_id)은 'IS NULL OR <> ALL' 로 먼저 통과시킨다(3값 논리).
--   p_exclude 가 NULL 이면 빈 목록으로 본다.
-- 기간: [p_since, p_until) 반개구간. NULL 이면 그쪽 끝이 없다. 앱이 KST 자정을 timestamptz 로 넘긴다.
--   granted_at 은 비어 있을 수 있어 기간 조건 앞에 'is not null' 을 둔다(기간이 둘 다 NULL 이면 미지급도 들어오는 함정).
-- 날짜 버킷: (<열> at time zone 'UTC' + interval '9 hours')::date = KST 날짜.
-- 표시 목록은 p_limit 과 타이브레이커(id)로 순서를 못 박는다.
--
-- 롤백: 함수 6개 drop. 표는 건드리지 않는다.

-- ① 기간 합계 한 행 — 대시보드 한 줄 · 새 메뉴 머리 숫자. GROUP BY 가 없어 값이 없어도 늘 한 행(0)이 나온다.
--    ⚠️ ok · ev 정의는 ②와 같은 글이다 — 고칠 땐 둘 다 같이. ②를 ①에서 끌어낼 수 없는 건 사람 수(distinct)가 날짜끼리 더해지지 않아서다.
create or replace function public.admin_referral_summary(p_since timestamptz, p_until timestamptz, p_exclude uuid[])
returns table (
  link_openers bigint,
  sharers bigint,
  signups bigint,
  granted bigint,
  invitee_stars bigint,
  inviter_stars bigint,
  payers bigint,
  paid_won bigint
)
language sql stable security definer set search_path = public as $$
  with ex as (select coalesce(p_exclude, '{}'::uuid[]) as ids),
  ok as (
    select r.id, r.invitee_user_id, r.created_at, r.granted_at
    from referrals r cross join ex
    where (r.inviter_user_id is null or r.inviter_user_id <> all(ex.ids))
      and (r.invitee_user_id is null or r.invitee_user_id <> all(ex.ids))
  ),
  ev as (
    select 'open'::text as k, coalesce(v.anon_id, v.user_id::text) as person, 0 as amt
    from page_views v cross join ex
    where left(v.path, 8) = '/invite/'
      and v.is_bot = false
      and (p_since is null or v.created_at >= p_since)
      and (p_until is null or v.created_at < p_until)
      and (v.user_id is null or v.user_id <> all(ex.ids))
      -- 주인 본인 방문(로그인) 또는 제외된 주인의 링크 방문. v.user_id 가 NULL 이면 앞 비교는 NULL 이라 뒤 비교만 남는다
      and not exists (
        select 1 from referral_codes rc
        where rc.code = substr(v.path, 9)
          and (rc.user_id = v.user_id or rc.user_id = any(ex.ids))
      )
    union all
    select 'share', coalesce(e.anon_id, e.user_id::text), 0
    from ui_events e cross join ex
    where e.event = 'invite_share_clicked'
      and (p_since is null or e.created_at >= p_since)
      and (p_until is null or e.created_at < p_until)
      and (e.user_id is null or e.user_id <> all(ex.ids))
    union all
    select 'signup', o.id::text, 0
    from ok o
    where (p_since is null or o.created_at >= p_since)
      and (p_until is null or o.created_at < p_until)
    union all
    select 'granted', o.id::text, 0
    from ok o
    where o.granted_at is not null
      and (p_since is null or o.granted_at >= p_since)
      and (p_until is null or o.granted_at < p_until)
    union all
    select 'invitee_star', null, s.amount
    from star_transactions s join ok o on s.user_id = o.invitee_user_id
    where s.source = 'referral_invitee'
      and (p_since is null or s.created_at >= p_since)
      and (p_until is null or s.created_at < p_until)
    union all
    select 'inviter_star', null, s.amount
    from star_transactions s join ok o on s.payment_id = 'referral_inviter:' || o.id::text
    where s.source = 'referral_inviter'
      and (p_since is null or s.created_at >= p_since)
      and (p_until is null or s.created_at < p_until)
    union all
    select 'pay', p.user_id::text, p.amount_won
    from payments p join ok o on p.user_id = o.invitee_user_id
    where p.status = 'completed'
      and (p_since is null or p.created_at >= p_since)
      and (p_until is null or p.created_at < p_until)
  )
  select
    (count(distinct ev.person) filter (where ev.k = 'open'))::bigint as link_openers,
    (count(distinct ev.person) filter (where ev.k = 'share'))::bigint as sharers,
    (count(*) filter (where ev.k = 'signup'))::bigint as signups,
    (count(*) filter (where ev.k = 'granted'))::bigint as granted,
    (coalesce(sum(ev.amt) filter (where ev.k = 'invitee_star'), 0))::bigint as invitee_stars,
    (coalesce(sum(ev.amt) filter (where ev.k = 'inviter_star'), 0))::bigint as inviter_stars,
    (count(distinct ev.person) filter (where ev.k = 'pay'))::bigint as payers,
    (coalesce(sum(ev.amt) filter (where ev.k = 'pay'), 0))::bigint as paid_won
  from ev
$$;

-- ② KST 날짜별 — ①과 같은 정의를 날짜로 나눈다. 활동 없는 날은 행이 없다.
--    ⚠️ ok · ev 정의는 ①과 같은 글이다 — 고칠 땐 둘 다 같이. 사람 수(distinct)는 날짜끼리 더해지지 않아 ①을 이 함수로 대신할 수 없다.
create or replace function public.admin_referral_daily(p_since timestamptz, p_exclude uuid[])
returns table (
  d date,
  link_openers bigint,
  sharers bigint,
  signups bigint,
  granted bigint,
  invitee_stars bigint,
  inviter_stars bigint,
  payers bigint,
  paid_won bigint
)
language sql stable security definer set search_path = public as $$
  with ex as (select coalesce(p_exclude, '{}'::uuid[]) as ids),
  ok as (
    select r.id, r.invitee_user_id, r.created_at, r.granted_at
    from referrals r cross join ex
    where (r.inviter_user_id is null or r.inviter_user_id <> all(ex.ids))
      and (r.invitee_user_id is null or r.invitee_user_id <> all(ex.ids))
  ),
  ev as (
    select (v.created_at at time zone 'UTC' + interval '9 hours')::date as d,
           'open'::text as k, coalesce(v.anon_id, v.user_id::text) as person, 0 as amt
    from page_views v cross join ex
    where left(v.path, 8) = '/invite/'
      and v.is_bot = false
      and (p_since is null or v.created_at >= p_since)
      and (v.user_id is null or v.user_id <> all(ex.ids))
      -- 주인 본인 방문(로그인) 또는 제외된 주인의 링크 방문. v.user_id 가 NULL 이면 앞 비교는 NULL 이라 뒤 비교만 남는다
      and not exists (
        select 1 from referral_codes rc
        where rc.code = substr(v.path, 9)
          and (rc.user_id = v.user_id or rc.user_id = any(ex.ids))
      )
    union all
    select (e.created_at at time zone 'UTC' + interval '9 hours')::date, 'share', coalesce(e.anon_id, e.user_id::text), 0
    from ui_events e cross join ex
    where e.event = 'invite_share_clicked'
      and (p_since is null or e.created_at >= p_since)
      and (e.user_id is null or e.user_id <> all(ex.ids))
    union all
    select (o.created_at at time zone 'UTC' + interval '9 hours')::date, 'signup', o.id::text, 0
    from ok o
    where (p_since is null or o.created_at >= p_since)
    union all
    select (o.granted_at at time zone 'UTC' + interval '9 hours')::date, 'granted', o.id::text, 0
    from ok o
    where o.granted_at is not null
      and (p_since is null or o.granted_at >= p_since)
    union all
    select (s.created_at at time zone 'UTC' + interval '9 hours')::date, 'invitee_star', null, s.amount
    from star_transactions s join ok o on s.user_id = o.invitee_user_id
    where s.source = 'referral_invitee'
      and (p_since is null or s.created_at >= p_since)
    union all
    select (s.created_at at time zone 'UTC' + interval '9 hours')::date, 'inviter_star', null, s.amount
    from star_transactions s join ok o on s.payment_id = 'referral_inviter:' || o.id::text
    where s.source = 'referral_inviter'
      and (p_since is null or s.created_at >= p_since)
    union all
    select (p.created_at at time zone 'UTC' + interval '9 hours')::date, 'pay', p.user_id::text, p.amount_won
    from payments p join ok o on p.user_id = o.invitee_user_id
    where p.status = 'completed'
      and (p_since is null or p.created_at >= p_since)
  )
  select
    ev.d as d,
    (count(distinct ev.person) filter (where ev.k = 'open'))::bigint as link_openers,
    (count(distinct ev.person) filter (where ev.k = 'share'))::bigint as sharers,
    (count(*) filter (where ev.k = 'signup'))::bigint as signups,
    (count(*) filter (where ev.k = 'granted'))::bigint as granted,
    (coalesce(sum(ev.amt) filter (where ev.k = 'invitee_star'), 0))::bigint as invitee_stars,
    (coalesce(sum(ev.amt) filter (where ev.k = 'inviter_star'), 0))::bigint as inviter_stars,
    (count(distinct ev.person) filter (where ev.k = 'pay'))::bigint as payers,
    (coalesce(sum(ev.amt) filter (where ev.k = 'pay'), 0))::bigint as paid_won
  from ev
  group by ev.d
  order by ev.d
$$;

-- ③ 초대한 사람 상위 — 기간 안에 초대 가입이 1건 이상인 사람만. 탈퇴한 초대한 사람(NULL)은 행이 없다.
--    granted_24h 는 기간과 무관하게 최근 24시간. friends_with_readings = 기간 안 별 받은 친구 중 상담(readings, 종류 무관)이 1건 이상인 사람.
create or replace function public.admin_referral_top_inviters(p_since timestamptz, p_exclude uuid[], p_limit int)
returns table (
  inviter_user_id uuid,
  nickname text,
  signups bigint,
  granted bigint,
  stars_earned bigint,
  granted_24h bigint,
  friends_with_readings bigint
)
language sql stable security definer set search_path = public as $$
  with ex as (select coalesce(p_exclude, '{}'::uuid[]) as ids),
  ok as (
    select r.id, r.inviter_user_id, r.created_at, r.granted_at,
           exists (select 1 from readings rd where rd.user_id = r.invitee_user_id) as has_reading
    from referrals r cross join ex
    where r.inviter_user_id is not null
      and r.inviter_user_id <> all(ex.ids)
      and (r.invitee_user_id is null or r.invitee_user_id <> all(ex.ids))
  ),
  per as (
    select o.inviter_user_id as uid,
      count(*) filter (where p_since is null or o.created_at >= p_since) as signups,
      count(*) filter (where o.granted_at is not null and (p_since is null or o.granted_at >= p_since)) as granted,
      count(*) filter (where o.granted_at is not null and o.granted_at >= now() - interval '24 hours') as granted_24h,
      count(*) filter (where o.granted_at is not null and (p_since is null or o.granted_at >= p_since) and o.has_reading)
        as friends_with_readings
    from ok o
    group by o.inviter_user_id
  ),
  earned as (
    select o.inviter_user_id as uid, sum(s.amount) as stars
    from star_transactions s join ok o on s.payment_id = 'referral_inviter:' || o.id::text
    where s.source = 'referral_inviter'
      and (p_since is null or s.created_at >= p_since)
    group by o.inviter_user_id
  )
  select
    p.uid as inviter_user_id,
    u.nickname::text as nickname,
    p.signups::bigint as signups,
    p.granted::bigint as granted,
    coalesce(e.stars, 0)::bigint as stars_earned,
    p.granted_24h::bigint as granted_24h,
    p.friends_with_readings::bigint as friends_with_readings
  from per p
  left join users u on u.id = p.uid
  left join earned e on e.uid = p.uid
  where p.signups > 0
  order by p.granted desc, p.signups desc, p.uid
  limit p_limit
$$;

-- ④ 최근 초대 — 최신순. 탈퇴한 쪽은 id · 별명이 NULL(화면이 '(탈퇴)'로 보인다).
--    invitee_readings = 친구의 상담 수(종류 무관, 전체 기간) · invitee_paid = 친구의 completed 결제가 있음.
create or replace function public.admin_referral_recent(p_exclude uuid[], p_limit int)
returns table (
  id uuid,
  created_at timestamptz,
  granted_at timestamptz,
  inviter_user_id uuid,
  inviter_nickname text,
  invitee_user_id uuid,
  invitee_nickname text,
  invitee_readings bigint,
  invitee_paid boolean
)
language sql stable security definer set search_path = public as $$
  with ex as (select coalesce(p_exclude, '{}'::uuid[]) as ids)
  select
    r.id as id,
    r.created_at as created_at,
    r.granted_at as granted_at,
    r.inviter_user_id as inviter_user_id,
    ui.nickname::text as inviter_nickname,
    r.invitee_user_id as invitee_user_id,
    uf.nickname::text as invitee_nickname,
    (select count(*) from readings rd where rd.user_id = r.invitee_user_id)::bigint as invitee_readings,
    exists (select 1 from payments p where p.user_id = r.invitee_user_id and p.status = 'completed') as invitee_paid
  from referrals r
  cross join ex
  left join users ui on ui.id = r.inviter_user_id
  left join users uf on uf.id = r.invitee_user_id
  where (r.inviter_user_id is null or r.inviter_user_id <> all(ex.ids))
    and (r.invitee_user_id is null or r.invitee_user_id <> all(ex.ids))
  order by r.created_at desc, r.id desc
  limit p_limit
$$;

-- ⑤ 별이 막힌 초대 — 동의를 다 마쳤는데 granted_at 이 빈 초대. 오래된 순.
--    p_versions = 현재 판 { "age14": …, "terms": …, "sensitive": … }(앱의 CONSENT_VERSIONS).
create or replace function public.admin_referral_stuck(p_versions jsonb, p_exclude uuid[], p_limit int)
returns table (
  id uuid,
  created_at timestamptz,
  inviter_user_id uuid,
  inviter_nickname text,
  invitee_user_id uuid,
  invitee_nickname text
)
language sql stable security definer set search_path = public as $$
  with ex as (select coalesce(p_exclude, '{}'::uuid[]) as ids),
  cand as (
    select r.id, r.created_at, r.inviter_user_id, r.invitee_user_id
    from referrals r cross join ex
    where r.granted_at is null
      and r.invitee_user_id is not null
      and r.invitee_user_id <> all(ex.ids)
      and (r.inviter_user_id is null or r.inviter_user_id <> all(ex.ids))
  ),
  latest as (
    select distinct on (c.user_id, c.item) c.user_id as uid, c.item as itm, c.action as act, c.version as ver
    from user_consents c
    where c.user_id in (select cand.invitee_user_id from cand)
    order by c.user_id, c.item, c.created_at desc, c.id desc
  ),
  done as (
    select l.uid
    from latest l
    group by l.uid
    having coalesce(bool_or(l.itm = 'age14' and l.act = 'granted' and l.ver = p_versions ->> 'age14'), false)
       and coalesce(bool_or(l.itm = 'terms' and l.act = 'granted' and l.ver = p_versions ->> 'terms'), false)
       and coalesce(bool_or(l.itm = 'sensitive' and l.act = 'granted' and l.ver = p_versions ->> 'sensitive'), false)
  )
  select
    c.id as id,
    c.created_at as created_at,
    c.inviter_user_id as inviter_user_id,
    ui.nickname::text as inviter_nickname,
    c.invitee_user_id as invitee_user_id,
    uf.nickname::text as invitee_nickname
  from cand c
  join done dn on dn.uid = c.invitee_user_id
  left join users ui on ui.id = c.inviter_user_id
  left join users uf on uf.id = c.invitee_user_id
  order by c.created_at, c.id
  limit p_limit
$$;

-- ⑥ 회원 상세 한 행 — 어드민 제외 없음(그 회원을 보는 화면이다).
--    invited_count · stars_earned = 그 회원의 'referral_inviter' 거래 수 · 합 전부(마이 탭 inviterSummary 와 같은 값).
--    초대받은 회원이면 초대한 사람(탈퇴면 NULL)과 별 받음 여부, 초대받지 않았으면 뒤 셋이 NULL.
create or replace function public.admin_referral_user(p_user_id uuid)
returns table (
  invited_count bigint,
  stars_earned bigint,
  inviter_user_id uuid,
  inviter_nickname text,
  invite_granted boolean
)
language sql stable security definer set search_path = public as $$
  select
    (select count(*) from star_transactions s
      where s.user_id = p_user_id and s.source = 'referral_inviter')::bigint as invited_count,
    (select coalesce(sum(s.amount), 0) from star_transactions s
      where s.user_id = p_user_id and s.source = 'referral_inviter')::bigint as stars_earned,
    r.inviter_user_id as inviter_user_id,
    u.nickname::text as inviter_nickname,
    case when r.id is null then null else r.granted_at is not null end as invite_granted
  from (select 1) as one
  left join referrals r on r.invitee_user_id = p_user_id
  left join users u on u.id = r.inviter_user_id
$$;

-- AGENTS.md: 새 SECURITY DEFINER 함수는 PUBLIC · anon · authenticated 셋 다 회수 + service_role 만.
revoke execute on function public.admin_referral_summary(timestamptz, timestamptz, uuid[]) from public, anon, authenticated;
grant execute on function public.admin_referral_summary(timestamptz, timestamptz, uuid[]) to service_role;
revoke execute on function public.admin_referral_daily(timestamptz, uuid[]) from public, anon, authenticated;
grant execute on function public.admin_referral_daily(timestamptz, uuid[]) to service_role;
revoke execute on function public.admin_referral_top_inviters(timestamptz, uuid[], int) from public, anon, authenticated;
grant execute on function public.admin_referral_top_inviters(timestamptz, uuid[], int) to service_role;
revoke execute on function public.admin_referral_recent(uuid[], int) from public, anon, authenticated;
grant execute on function public.admin_referral_recent(uuid[], int) to service_role;
revoke execute on function public.admin_referral_stuck(jsonb, uuid[], int) from public, anon, authenticated;
grant execute on function public.admin_referral_stuck(jsonb, uuid[], int) to service_role;
revoke execute on function public.admin_referral_user(uuid) from public, anon, authenticated;
grant execute on function public.admin_referral_user(uuid) to service_role;
