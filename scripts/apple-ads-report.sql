-- 애플 검색 광고 시험 보고 — 설계 docs/superpowers/specs/2026-12-14-애플-검색-광고-시험-design.md 4-1·4-4
-- 사용: 아래 params 의 두 날짜(KST, 둘 다 포함)만 고쳐서
--   SUPABASE_PAT=<값> node scripts/run-prod-query.mjs scripts/apple-ads-report.sql
-- 출력: 날짜(KST)마다 한 행 + 맨 아래 합계 한 행(d 가 NULL). 지인 6명 제외(앞 8자리). 숫자는 대화로만 보고한다.
--
-- 정의
--   ios_new · android_new · app_unknown
--     그날 가입한 회원 중 어드민 앱 가입(가입 뒤 24시간 안 첫 방문 — 봇 제외 — 의 browser_env = 'app',
--     20261128000000_admin_platform_split.sql 과 같은 정의). 기기 = 그 회원의 가장 이른 app_refresh_tokens 행의
--     platform(앱이 로그인 때 보낸다). 행이 없거나 NULL 이면 app_unknown
--   ios_existing_first · android_existing_first · existing_unknown
--     그 회원의 가장 이른 app_refresh_tokens.created_at 이 그날이고 위 앱 가입으로 세지 않은 사람
--     (기존 회원의 첫 앱 로그인 — 웹으로 가입하고 몇 분 뒤 앱에 들어온 사람 포함). 한 사람은 한 줄에만 들어간다.
--     앱으로 가입했는데 24시간 안 방문 기록이 없는 드문 경우도 여기 든다(어드민도 앱 가입으로 안 센다)
--   ios_new_mature7 · ios_new_payers7 · ios_new_won7 · ios_new_return7
--     ios_new 중 가입 뒤 7일이 지난 사람 · 그중 7일 안 completed 결제가 있는 사람 · 그 금액(수단 무관, 스토어 수수료 전)
--     · 가입한 KST 날짜와 다른 날짜에 7일 안 방문(봇 제외, 앱·웹 무관)이 있는 사람. 7일이 안 지난 사람은 분모에서 뺀다
--   meta_spend  ad_spend 의 platform = 'meta' 그날 합(지인 제외 없음)
--   meta_signups · meta_mature7 · meta_payers7 · meta_won7
--     그날 가입 중 user_acquisition.utm_source = 'meta' 와, 위 *_7 과 같은 정의
-- 주의: 탈퇴하면 users·app_refresh_tokens 행이 사라져 지난 날짜 숫자가 나중에 줄 수 있다

with
params as (select date '2026-12-15' as start_kst, date '2026-12-28' as end_kst),
win as (
  select start_kst, end_kst,
         start_kst::timestamp at time zone 'Asia/Seoul' as t0,
         (end_kst + 1)::timestamp at time zone 'Asia/Seoul' as t1
  from params
),
ex as (select unnest(array[
  '9ff43266','b9e5dd5a','7f83a4d7','a3bcc2c7','3d648ebe','d8fdcdd0'
]) as p),
su as (
  select u.id as user_id, u.created_at as signup_at,
         (u.created_at at time zone 'UTC' + interval '9 hours')::date as d
  from users u cross join win
  where u.created_at >= win.t0 and u.created_at < win.t1
    and left(u.id::text, 8) not in (select p from ex)
),
first_login as (
  select distinct on (t.user_id) t.user_id, t.created_at as first_at, t.platform
  from app_refresh_tokens t
  where left(t.user_id::text, 8) not in (select p from ex)
  order by t.user_id, t.created_at
),
app_new as (
  select s.user_id, s.d, s.signup_at,
         case fl.platform when 'ios' then 'ios_new' when 'android' then 'android_new' else 'app_unknown' end as cat
  from su s
  join lateral (
    select pv.browser_env from page_views pv
    where pv.user_id = s.user_id and pv.is_bot = false
      and pv.created_at >= s.signup_at and pv.created_at < s.signup_at + interval '24 hours'
    order by pv.created_at limit 1
  ) f on true
  left join first_login fl on fl.user_id = s.user_id
  where f.browser_env = 'app'
),
cls as (
  select user_id, d, signup_at, cat from app_new
  union all
  select fl.user_id, (fl.first_at at time zone 'UTC' + interval '9 hours')::date, u.created_at,
         case fl.platform when 'ios' then 'ios_existing_first' when 'android' then 'android_existing_first'
              else 'existing_unknown' end
  from first_login fl
  join users u on u.id = fl.user_id
  cross join win
  where fl.first_at >= win.t0 and fl.first_at < win.t1
    and not exists (select 1 from app_new a where a.user_id = fl.user_id)
),
cohort as (
  select 'ios' as k, user_id, d, signup_at from cls where cat = 'ios_new'
  union all
  select 'meta', s.user_id, s.d, s.signup_at
  from su s join user_acquisition ua on ua.user_id = s.user_id
  where ua.utm_source = 'meta'
),
per_user as (
  select c.k, c.d,
         c.signup_at <= now() - interval '7 days' as mature,
         (select coalesce(sum(p.amount_won), 0) from payments p
           where p.user_id = c.user_id and p.status = 'completed'
             and p.created_at >= c.signup_at and p.created_at < c.signup_at + interval '7 days') as won7,
         exists (select 1 from page_views pv
           where pv.user_id = c.user_id and pv.is_bot = false
             and pv.created_at > c.signup_at and pv.created_at < c.signup_at + interval '7 days'
             and (pv.created_at at time zone 'UTC' + interval '9 hours')::date <> c.d) as ret7
  from cohort c
),
days as (
  select generate_series(start_kst, end_kst, interval '1 day')::date as d from params
),
daily as (
  select days.d,
    (select count(*) from cls where cls.d = days.d and cat = 'ios_new') as ios_new,
    (select count(*) from cls where cls.d = days.d and cat = 'android_new') as android_new,
    (select count(*) from cls where cls.d = days.d and cat = 'app_unknown') as app_unknown,
    (select count(*) from per_user u where u.d = days.d and k = 'ios' and mature) as ios_new_mature7,
    (select count(*) from per_user u where u.d = days.d and k = 'ios' and mature and won7 > 0) as ios_new_payers7,
    (select coalesce(sum(won7), 0) from per_user u where u.d = days.d and k = 'ios' and mature) as ios_new_won7,
    (select count(*) from per_user u where u.d = days.d and k = 'ios' and mature and ret7) as ios_new_return7,
    (select count(*) from cls where cls.d = days.d and cat = 'ios_existing_first') as ios_existing_first,
    (select count(*) from cls where cls.d = days.d and cat = 'android_existing_first') as android_existing_first,
    (select count(*) from cls where cls.d = days.d and cat = 'existing_unknown') as existing_unknown,
    (select coalesce(sum(spend_won), 0) from ad_spend a where a.platform = 'meta' and a.spend_date = days.d) as meta_spend,
    (select count(*) from per_user u where u.d = days.d and k = 'meta') as meta_signups,
    (select count(*) from per_user u where u.d = days.d and k = 'meta' and mature) as meta_mature7,
    (select count(*) from per_user u where u.d = days.d and k = 'meta' and mature and won7 > 0) as meta_payers7,
    (select coalesce(sum(won7), 0) from per_user u where u.d = days.d and k = 'meta' and mature) as meta_won7
  from days
)
-- 최종 출력
select * from (
  select * from daily
  union all
  select null::date, sum(ios_new), sum(android_new), sum(app_unknown),
         sum(ios_new_mature7), sum(ios_new_payers7), sum(ios_new_won7), sum(ios_new_return7),
         sum(ios_existing_first), sum(android_existing_first), sum(existing_unknown),
         sum(meta_spend), sum(meta_signups), sum(meta_mature7), sum(meta_payers7), sum(meta_won7)
  from daily
) t
order by d nulls last;
