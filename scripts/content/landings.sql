-- 콘텐츠(검색·인스타 자연·쇼츠)로 처음 온 사람 → 로그인 → 리딩. 지난 7일(KST), 읽기 전용.
-- 실행: <env 올린 셸> node scripts/run-prod-query.mjs scripts/content/landings.sql  (weekly-report.ts 도 이 파일을 쓴다)
-- 지인 6명(user_id 앞 8자리)은 방문자(anon_id) 단위로 통째로 뺀다 — 로그인 표시만 지우면 사람 수에는 남는다.
-- 출처를 못 알아도(직접·리퍼러 지운 인앱 브라우저·utm 없는 공유) 고민 글 착지면 센다(계획 Task 8).
with first_view as (
  select distinct on (anon_id) anon_id, created_at, path, utm_source, referrer
  from page_views
  where is_bot = false and anon_id is not null
    and created_at >= date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul' - interval '7 days'
    and anon_id not in (
      select x.anon_id from page_views x
      where x.anon_id is not null and x.user_id is not null
        and left(x.user_id::text, 8) in ('9ff43266','b9e5dd5a','7f83a4d7','a3bcc2c7','3d648ebe','d8fdcdd0'))
  order by anon_id, created_at
),
src as (
  select *,
    case
      when lower(utm_source) in ('ig_organic', 'yt_shorts') then lower(utm_source)
      when referrer ~* 'naver\.' then 'naver'
      when referrer ~* 'google\.' then 'google'
      when referrer ~* 'daum\.' then 'daum'
      when referrer ~* '(bing|yahoo|zum)\.' then 'search_etc'
      when split_part(path, '?', 1) like '/guide/q/%' then 'guide_direct'
    end as source
  from first_view
),
people as (
  select s.anon_id, s.source, split_part(s.path, '?', 1) as landing, s.created_at,
    (select p.user_id from page_views p
      where p.anon_id = s.anon_id and p.user_id is not null
      order by p.created_at limit 1) as user_id
  from src s
  where s.source is not null
)
select source, landing, count(*) as people,
  count(user_id) as logged_in,
  count(*) filter (where exists (select 1 from readings r where r.user_id = people.user_id and r.created_at >= people.created_at)) as read_after
from people
group by source, landing
order by people desc;
