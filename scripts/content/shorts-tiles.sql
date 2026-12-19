-- 쇼츠 안내 페이지(/shorts) 칸별 — 지난 7일(KST), 읽기 전용. 설계 2026-12-19-쇼츠-시리즈-안내페이지 §6.
-- 실행: weekly-report.ts 가 이 파일을 읽어 지인 제외 목록(env CONTENT_EXCLUDED_USER_PREFIXES)을 끼워 돌린다.
--   공개 저장소라 회원번호 앞자리는 여기 적지 않는다.
-- 대상은 그 주에 /shorts 를 본 방문자 전부다(처음 온 사람만 거르지 않는다 — 예전 손님이 쇼츠 보고 다시 온 것도 센다).
--   꼬리표(utm)로 거르지 않는다 — 직접 입력·공유로 온 사람도 '본 사람'이다.
-- 칸 누름 = ui_events 'shorts_tile_clicked'(meta.category). 로그인·리딩은 칸을 누른 시각(본 사람 줄은 처음 본 시각) 뒤만.
--   로그인 = 그 뒤 페이지뷰에 회원번호가 붙었는가(원래 회원이 로그인한 채 온 것도 포함).
with excluded as (
  select distinct x.anon_id from page_views x
  where x.anon_id is not null and x.user_id is not null
    and left(x.user_id::text, 8) in (/*EXCLUDED_USER_PREFIXES*/)
),
since as (
  select date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul' - interval '7 days' as t
),
viewers as (
  select pv.anon_id, min(pv.created_at) as at
  from page_views pv cross join since
  where pv.path = '/shorts' and pv.is_bot = false and pv.anon_id is not null
    and pv.created_at >= since.t
    and pv.anon_id not in (select anon_id from excluded)
  group by pv.anon_id
),
clicks as (
  select e.anon_id, coalesce(e.meta->>'category', '(모름)') as category, min(e.created_at) as at
  from ui_events e cross join since
  where e.event = 'shorts_tile_clicked' and e.anon_id is not null
    and e.created_at >= since.t
    and e.anon_id in (select anon_id from viewers)
  group by e.anon_id, coalesce(e.meta->>'category', '(모름)')
),
base as (
  select '(본 사람)' as category, anon_id, at, 0 as ord from viewers
  union all
  select category, anon_id, at, 1 as ord from clicks
),
marked as (
  select b.*,
    -- 처음 온 사람 = 전체 이력 첫 방문이 /shorts 이고 그 첫 방문이 이번 주(landings.sql 과 같은 뜻 — 예전 주 첫 방문자를 매주 다시 세지 않게)
    coalesce((select p.path = '/shorts' and p.created_at >= (select t from since)
      from page_views p where p.anon_id = b.anon_id order by p.created_at limit 1), false) as is_new,
    (select p.user_id from page_views p
      where p.anon_id = b.anon_id and p.user_id is not null and p.created_at >= b.at
      order by p.created_at limit 1) as user_id
  from base b
)
select category,
  count(*) as people,
  count(*) filter (where is_new) as new_visitors,
  count(user_id) as logged_in,
  count(*) filter (where exists (
    select 1 from readings r where r.user_id = marked.user_id and r.created_at >= marked.at)) as read_after
from marked
group by category, ord
order by ord, people desc;
