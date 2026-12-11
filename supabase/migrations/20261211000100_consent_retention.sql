-- 동의 게이트 — 광고 동의 출처 'consent_screen' 추가, 위기 기록 탈퇴 삭제, 재가입 보너스 차단 해시 3년 보관.
-- 설계: 동의 화면·약관 점검 설계(claude/consent-terms).
--   (a)(b) 새 동의 화면에서 받는 광고 동의의 출처 값 'consent_screen' 을 CHECK 와 함수 허용 목록에 더한다.
--   (c) sensitive_alerts.user_id FK 를 SET NULL → CASCADE. 탈퇴하면 위기 기록도 함께 지운다.
--   (d) purge_expired_records 의 bonus_claims·account_withdrawals 보관 기준만 1년 → 3년. 나머지 표의 1년 기준은 그대로.
-- 두 함수는 앞 정의(20261108000000, 20261122020000)를 글자 그대로 두고 위 부분만 바꿨다.
--
-- 제약 이름은 자동 생성이라 환경마다 다를 수 있어, pg_constraint 에서 찾아 지우고 이름을 붙여 다시 만든다(다시 돌려도 안전).
-- 🔴 함수 (d) 는 되돌릴 수 없는 삭제를 하는 함수다. p_execute = true 일 때만 바꾼다(앞 정의와 같음).
-- 롤백: (a) CHECK 에서 'consent_screen' 제외 + (c) FK 를 SET NULL 로 + 앞 두 함수 정의를 다시 실행. 이미 3년으로 남긴 해시는 1년 기준으로 다시 지워질 수 있다.

-- (a) ad_consent_events.source CHECK 다시 만들기
do $$
declare
  v_name text;
begin
  for v_name in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.ad_consent_events'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%source%'
  loop
    execute format('alter table public.ad_consent_events drop constraint %I', v_name);
  end loop;
end
$$;

alter table public.ad_consent_events
  add constraint ad_consent_events_source_check check (source in (
    'first_reading_end','second_launch','reading_end','byeolmaru_first','birthday',
    'settings','unsubscribe_button','unsubscribe_line','reconfirm_popup','reconfirm_push',
    'consent_screen'
  ));

-- (c) sensitive_alerts.user_id FK → ON DELETE CASCADE
do $$
declare
  v_name text;
begin
  for v_name in
    select c.conname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = 'public.sensitive_alerts'::regclass
      and c.contype = 'f'
      and a.attname = 'user_id'
  loop
    execute format('alter table public.sensitive_alerts drop constraint %I', v_name);
  end loop;
end
$$;

alter table public.sensitive_alerts
  add constraint sensitive_alerts_user_id_fkey
  foreign key (user_id) references public.users(id) on delete cascade;

-- (b) push_set_ad_consent — 허용 목록에 'consent_screen' 만 더했다
-- ⑤ 동의·철회 + 결과 통지 기록 + (수신거부 표면) 표 사용 표시를 한 트랜잭션으로.
--    p_send_id(수신거부 표)는 철회에만 쓴다. 그 회원의 '광고' 발송이고 아직 안 쓴 표일 때만 진행한다.
--    거절 이유: token_invalid(없는 발송·남의 발송·정보성 발송) / token_used(이미 쓴 표).
--    돌려주는 값: { ok, reason?, changed, status, at }
--    SECURITY INVOKER — service_role 이 표 권한으로 부른다(권한 상승 없음).
create or replace function public.push_set_ad_consent(
  p_user_id uuid,
  p_grant boolean,
  p_source text,
  p_send_id bigint default null
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_status text;
  v_changed boolean := false;
begin
  -- 상태가 안 바뀌는 호출에서도 잘못된 source 를 바로 드러낸다(이벤트 CHECK 는 바뀔 때만 걸린다)
  if p_source is null or p_source not in (
    'first_reading_end','second_launch','reading_end','byeolmaru_first','birthday',
    'settings','unsubscribe_button','unsubscribe_line','reconfirm_popup','consent_screen'
  ) then
    raise exception 'push_set_ad_consent: bad source %', p_source;
  end if;
  if p_send_id is not null and p_grant then
    raise exception 'push_set_ad_consent: unsubscribe token cannot grant';
  end if;

  -- 같은 회원의 동의·철회를 줄 세운다 — 행이 아직 없는 첫 동의는 FOR UPDATE 로 잠글 행이 없어,
  -- 동시에 두 번 들어오면 둘 다 '바뀜'으로 이벤트·통지가 두 번 남았다
  perform pg_advisory_xact_lock(hashtextextended('push_set_ad_consent:' || p_user_id::text, 0));

  if p_send_id is not null then
    update public.push_sends
       set unsubscribed_at = v_now
     where id = p_send_id
       and user_id = p_user_id
       and class = 'ad'
       and unsubscribed_at is null;
    if not found then
      if exists (select 1 from public.push_sends where id = p_send_id and user_id = p_user_id and class = 'ad') then
        return jsonb_build_object('ok', false, 'reason', 'token_used');
      end if;
      return jsonb_build_object('ok', false, 'reason', 'token_invalid');
    end if;
  end if;

  select status into v_status from public.ad_consents where user_id = p_user_id;

  if p_grant then
    if v_status is distinct from 'granted' then
      insert into public.ad_consents (user_id, status, first_granted_at, granted_at, updated_at)
      values (p_user_id, 'granted', v_now, v_now, v_now)
      on conflict (user_id) do update
        set status = 'granted', granted_at = v_now, updated_at = v_now;
      v_status := 'granted';
      v_changed := true;
    end if;
  else
    if v_status = 'granted' then
      update public.ad_consents
         set status = 'withdrawn', withdrawn_at = v_now, updated_at = v_now
       where user_id = p_user_id;
      v_status := 'withdrawn';
      v_changed := true;
    end if;
  end if;

  if v_changed then
    insert into public.ad_consent_events (user_id, event, source)
    values (p_user_id, case when p_grant then 'grant' else 'withdraw' end, p_source),
           (p_user_id, 'result_notice', p_source);
  end if;

  return jsonb_build_object(
    'ok', true,
    'changed', v_changed,
    'status', coalesce(v_status, 'none'),
    'at', v_now
  );
end;
$$;

revoke all on function public.push_set_ad_consent(uuid, boolean, text, bigint) from public, anon, authenticated;
grant execute on function public.push_set_ad_consent(uuid, boolean, text, bigint) to service_role;

-- (d) purge_expired_records — bonus_claims·account_withdrawals 만 3년
create or replace function public.purge_expired_records(p_execute boolean default false)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_execute boolean := coalesce(p_execute, false);
  v_year_ago timestamptz := now() - interval '1 year';
  v_three_years_ago timestamptz := now() - interval '3 years';
  v_quarter_ago timestamptz := now() - interval '3 months';
  v_withdrawals bigint;
  v_claims bigint;
  v_alerts bigint;
  v_notes bigint;
  v_logs bigint;
  v_page_views bigint;
  v_ui_events bigint;
  v_surveys bigint;
  v_old_logs bigint;
  v_admin_actions bigint;
begin
  if exists (select 1 from public.user_identities where provider not in ('kakao', 'apple')) then
    raise exception 'purge_expired_records: unknown login provider';
  end if;

  -- 각 문장은 '대상'을 한 번만 정하고 v_execute 일 때만 그 대상을 바꾼다(세는 것과 지우는 것이 어긋나지 않게)
  with members as (
    select encode(sha256(convert_to(
             case i.provider when 'apple' then 'apple:' || i.provider_user_id else i.provider_user_id end,
             'UTF8')), 'hex') as hash
    from public.user_identities i
    union
    -- 로그인 수단 행이 없는 옛 카카오 회원(lib/auth/user-identity.ts 의 보충 경로와 같은 이유)
    select encode(sha256(convert_to(u.kakao_id::text, 'UTF8')), 'hex')
    from public.users u
    where u.kakao_id is not null
  ), expired as (
    select c.kakao_id_hash, c.bonus_type
    from public.bonus_claims c
    where c.claimed_at < v_three_years_ago
      and not exists (select 1 from members m where m.hash = c.kakao_id_hash)
      and not exists (
        select 1 from public.account_withdrawals w
        where w.kakao_id_hash = c.kakao_id_hash and w.withdrawn_at >= v_three_years_ago
      )
  ), purged as (
    delete from public.bonus_claims c
    using expired e
    where v_execute and c.kakao_id_hash = e.kakao_id_hash and c.bonus_type = e.bonus_type
    returning 1
  )
  select count(*) into v_claims from expired;

  with expired as (
    select w.id from public.account_withdrawals w where w.withdrawn_at < v_three_years_ago
  ), purged as (
    delete from public.account_withdrawals w using expired e where v_execute and w.id = e.id
    returning 1
  )
  select count(*) into v_withdrawals from expired;

  with expired as (
    select s.id from public.sensitive_alerts s where s.created_at < v_year_ago
  ), purged as (
    delete from public.sensitive_alerts s using expired e where v_execute and s.id = e.id
    returning 1
  )
  select count(*) into v_alerts from expired;

  -- 검토 라우트가 메모를 작업 기록에도 복사한다. 1년 안의 알림에 딸린 것만 남긴다(이미 없는 알림의 사본도 비운다)
  with expired as (
    select a.id from public.admin_actions a
    where a.action = 'sensitive_review'
      and coalesce(a.payload ->> 'note', '') <> ''
      and not exists (
        select 1 from public.sensitive_alerts s
        where s.id::text = a.target_id and s.created_at >= v_year_ago
      )
  ), purged as (
    update public.admin_actions a set payload = a.payload - 'note'
    from expired e
    where v_execute and a.id = e.id
    returning 1
  )
  select count(*) into v_notes from expired;

  with expired as (
    select l.id from public.error_logs l
    where l.created_at < v_quarter_ago and (l.ip is not null or l.user_agent is not null)
  ), purged as (
    update public.error_logs l set ip = null, user_agent = null
    from expired e
    where v_execute and l.id = e.id
    returning 1
  )
  select count(*) into v_logs from expired;

  -- 아래 넷이 애플-4-3A
  with expired as (
    select p.id from public.page_views p
    where p.created_at < v_year_ago
      and (
        p.user_id is not null or p.anon_id is not null or p.referrer is not null
        or (p.utm_source = 'byeoljari' and p.utm_content is not null)
      )
  ), purged as (
    update public.page_views p set
      user_id = null,
      anon_id = null,
      referrer = null,
      utm_content = case when p.utm_source = 'byeoljari' then null else p.utm_content end
    from expired e
    where v_execute and p.id = e.id
    returning 1
  )
  select count(*) into v_page_views from expired;

  -- meta 는 객체일 때만 손댄다(문자열 "shareId" 에도 ? 가 참이고, 객체가 아니면 키 빼기가 오류다)
  with expired as (
    select u.id from public.ui_events u
    where u.created_at < v_year_ago
      and (
        u.user_id is not null or u.anon_id is not null or u.reading_id is not null
        or (
          jsonb_typeof(u.meta) = 'object'
          and (u.meta ? 'shareId' or u.meta ->> 'next' like '/fortune/byeoljari/%')
        )
      )
  ), purged as (
    update public.ui_events u set
      user_id = null,
      anon_id = null,
      reading_id = null,
      meta = case
        when jsonb_typeof(u.meta) = 'object' and u.meta ->> 'next' like '/fortune/byeoljari/%' then u.meta - 'shareId' - 'next'
        when jsonb_typeof(u.meta) = 'object' then u.meta - 'shareId'
        else u.meta
      end
    from expired e
    where v_execute and u.id = e.id
    returning 1
  )
  select count(*) into v_ui_events from expired;

  with expired as (
    select r.id from public.survey_responses r where r.created_at < v_year_ago
  ), purged as (
    delete from public.survey_responses r using expired e where v_execute and r.id = e.id
    returning 1
  )
  select count(*) into v_surveys from expired;

  -- 접속 로그 비우기 뒤에 둔다 — 세기만 할 때와 지울 때의 log_ip_ua 가 같게
  with expired as (
    select l.id from public.error_logs l where l.created_at < v_year_ago
  ), purged as (
    delete from public.error_logs l using expired e where v_execute and l.id = e.id
    returning 1
  )
  select count(*) into v_old_logs from expired;

  -- 애플-14A. 적힌 id 는 주소에서 온 글자라 대소문자를 맞춰 비교한다(현재 회원 것을 비우지 않게)
  -- 회수는 현재 회원에게 보낸 팝업 집합을 한 번만 만들어 잇는다(행마다 다시 훑으면 제한 시간에 걸린다)
  with live_popups as materialized (
    select lower(s.target_id) as popup_id
    from public.admin_actions s
    join public.users u on u.id::text = lower(s.payload ->> 'targetUserId')
    where s.action = 'popup_send'
  ), expired as (
    select a.id from public.admin_actions a
    where (
        a.target_type = 'user' and a.target_id is not null
        and not exists (select 1 from public.users u where u.id::text = lower(a.target_id))
      ) or (
        a.action = 'popup_send' and a.payload ->> 'targetUserId' is not null
        and not exists (select 1 from public.users u where u.id::text = lower(a.payload ->> 'targetUserId'))
      ) or (
        a.action = 'popup_revoke' and a.payload ->> 'broadcast' = 'false' and a.payload ? 'title'
        and not exists (select 1 from live_popups k where k.popup_id = lower(a.target_id))
      )
  ), purged as (
    update public.admin_actions a set
      target_id = case when a.target_type = 'user' then null else a.target_id end,
      payload = case when a.target_type = 'user' then a.payload - 'reason' else a.payload - 'targetUserId' - 'title' end
    from expired e
    where v_execute and a.id = e.id
    returning 1
  )
  select count(*) into v_admin_actions from expired;

  return jsonb_build_object(
    'executed', v_execute,
    'withdrawals', v_withdrawals,
    'bonus_claims', v_claims,
    'sensitive_alerts', v_alerts,
    'review_notes', v_notes,
    'log_ip_ua', v_logs,
    'page_view_ids', v_page_views,
    'ui_event_ids', v_ui_events,
    'survey_responses', v_surveys,
    'error_logs', v_old_logs,
    'admin_action_ids', v_admin_actions
  );
end;
$$;

revoke execute on function public.purge_expired_records(boolean) from public, anon, authenticated;
grant execute on function public.purge_expired_records(boolean) to service_role;
