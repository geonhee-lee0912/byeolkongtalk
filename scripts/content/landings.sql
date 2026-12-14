-- 콘텐츠(검색·인스타 자연·쇼츠·네이버 블로그)로 처음 온 사람 → 로그인 → 리딩. 지난 7일(KST), 읽기 전용.
-- 실행: weekly-report.ts 가 이 파일을 읽어 지인 제외 목록(env CONTENT_EXCLUDED_USER_PREFIXES)을 끼워 돌린다.
--   공개 저장소라 회원번호 앞자리는 여기 적지 않는다 — 이 파일만 run-prod-query 로 돌리면 자리표시 때문에 실패한다.
-- 지인 6명(user_id 앞 8자리)은 방문자(anon_id) 단위로 통째로 뺀다 — 로그인 표시만 지우면 사람 수에는 남는다.
-- 출처를 못 알아도(직접·리퍼러 지운 인앱 브라우저·utm 없는 공유) 고민 글 착지면 센다(계획 Task 8).
with first_view as (
  select distinct on (anon_id) anon_id, created_at, path, utm_source, referrer
  from page_views
  where is_bot = false and anon_id is not null
    and anon_id not in (
      select x.anon_id from page_views x
      where x.anon_id is not null and x.user_id is not null
        and left(x.user_id::text, 8) in (/*EXCLUDED_USER_PREFIXES*/))
  order by anon_id, created_at
),
-- 첫 방문은 전체 이력에서 고른 다음 기간을 건다 — 예전 손님의 지난주 재방문을 '처음 온 사람'으로 세지 않게
this_week as (
  select * from first_view
  where created_at >= date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul' - interval '7 days'
),
src as (
  select *,
    case
      when lower(utm_source) in ('ig_organic', 'yt_shorts', 'naver_blog') then lower(utm_source)
      when referrer ~* 'blog\.naver\.' then 'naver_blog'  -- 꼬리표 없는 블로그 링크(프로필·이웃 글)도 블로그로
      when referrer ~* 'naver\.' then 'naver'
      when referrer ~* 'google\.' then 'google'
      when referrer ~* 'daum\.' then 'daum'
      when referrer ~* '(bing|yahoo|zum)\.' then 'search_etc'
      when split_part(path, '?', 1) like '/guide/q/%' then 'guide_direct'
    end as source
  from this_week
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
