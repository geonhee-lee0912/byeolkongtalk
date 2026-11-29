-- 대시보드 웹/앱 나눠 보기 (2026-11-29)
-- 설계: docs/superpowers/specs/2026-11-29-대시보드-웹앱-나눠보기-design.md
--
-- 대시보드의 오늘 카드 · 전체 누적 · 별마루 구독 칸을 **기존 정의 그대로** 웹/앱으로 나눈다.
-- 기준 = 일어난 곳(운영자 11-29). 앱 흔적이 없으면 웹 → 웹 + 앱 = 기존 칸 숫자(불변식).
-- 기존 RPC·표는 건드리지 않는다. 새 함수 3개(판정 보조 2 + 집계 1).

-- 그 시각에 그 사람이 앱에 있었나 — 시각 기준 -30분 ~ +1분 안에서 **가장 가까운** 방문 기록(봇 제외)이
-- 앱 웹뷰(browser_env='app')면 true. 기록이 없거나 browser_env 가 NULL 이면 false(=웹).
-- 상담·구독 시작은 화면 이동 직후에 생기므로 직전 방문이 있다(운영 실측: 최근 14일 상담 전부).
CREATE OR REPLACE FUNCTION admin_event_is_app(p_user UUID, p_at TIMESTAMPTZ)
RETURNS BOOLEAN
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT COALESCE((
    SELECT pv.browser_env = 'app'
    FROM page_views pv
    WHERE pv.user_id = p_user
      AND pv.is_bot = false
      AND pv.created_at > p_at - INTERVAL '30 minutes'
      AND pv.created_at <= p_at + INTERVAL '1 minute'
    ORDER BY abs(extract(epoch FROM pv.created_at - p_at))
    LIMIT 1
  ), false);
$$;

-- 가입을 앱에서 했나 — 가입 시각 이후 24시간 안 첫 방문 기록(봇 제외)이 앱이면 true.
-- admin_platform_daily·admin_platform_summary(20261128000000)의 가입 판정과 같다. 단 거기의 '모름'은 여기선 웹.
CREATE OR REPLACE FUNCTION admin_signup_is_app(p_user UUID, p_at TIMESTAMPTZ)
RETURNS BOOLEAN
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT COALESCE((
    SELECT pv.browser_env = 'app'
    FROM page_views pv
    WHERE pv.user_id = p_user
      AND pv.is_bot = false
      AND pv.created_at >= p_at
      AND pv.created_at < p_at + INTERVAL '24 hours'
    ORDER BY pv.created_at
    LIMIT 1
  ), false);
$$;

-- 대시보드 칸별 웹/앱. 행 = (metric, win, web, app). 행이 없는 조합은 0 — 화면 변환이 채운다.
--   metric · win
--   signups      today · yesterday · all   users (가입 판정)
--   tarot        today · yesterday         readings: consultation_type='tarot' AND (emotion_tag IS NULL OR NOT LIKE 'fortune:%')
--   fortune      today · yesterday         readings: emotion_tag LIKE 'fortune:%'
--   bm_report · bm_card · bm_pair  today · yesterday   byeolmaru_daily_report / _daily_card / _pair_narrative
--   readings     all                       readings 전체(누적 칸)
--   revenue      today · yesterday · all   payments completed 금액 합(원). 앱 = pg_provider apple·google
--   sub_started  today · last7             byeolmaru_subscriptions 행 수(started_at 창) — admin_layer2_subscription.started 와 같다
--   sub_expired  today · last7             마지막 만료가 창 안이고 이미 지난 사람 — 같은 함수의 expired
--   sub_active   now                       마지막 만료가 아직 안 온 사람 — 같은 함수의 active_now
--   구독 만료·구독 중의 웹/앱 = 그 사람의 마지막 구독 행을 시작한 곳.
-- 창: today = [p_today, ∞) · yesterday = [p_yesterday, p_today) · last7 = [p_win7, ∞) · all = 전체.
-- 어드민 제외는 기존 칸과 같다(users.id·readings.user_id·별마루 user_id 는 <> ALL, payments 는 NULL 포함).
CREATE OR REPLACE FUNCTION admin_dashboard_platform(
  p_today TIMESTAMPTZ, p_yesterday TIMESTAMPTZ, p_win7 TIMESTAMPTZ, p_exclude UUID[]
)
RETURNS TABLE (metric TEXT, win TEXT, web BIGINT, app BIGINT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH ex AS (SELECT COALESCE(p_exclude, '{}'::uuid[]) AS ids),
  rd AS (
    SELECT r.created_at, r.consultation_type, r.emotion_tag,
           admin_event_is_app(r.user_id, r.created_at) AS is_app
    FROM readings r CROSS JOIN ex
    WHERE r.user_id <> ALL(ex.ids)
  ),
  bm AS (
    SELECT 'bm_report'::text AS k, b.user_id, b.created_at FROM byeolmaru_daily_report b WHERE b.created_at >= p_yesterday
    UNION ALL
    SELECT 'bm_card', b.user_id, b.created_at FROM byeolmaru_daily_card b WHERE b.created_at >= p_yesterday
    UNION ALL
    SELECT 'bm_pair', b.user_id, b.created_at FROM byeolmaru_pair_narrative b WHERE b.created_at >= p_yesterday
  ),
  sub AS (
    SELECT s.user_id, s.started_at, s.expires_at
    FROM byeolmaru_subscriptions s CROSS JOIN ex
    WHERE s.user_id <> ALL(ex.ids)
  ),
  sub_last AS (
    -- 그 사람의 구독 타임라인 끝(admin_layer2_subscription 의 sub_user 와 같은 MAX(expires_at))과 그 행의 시작 시각
    SELECT DISTINCT ON (s.user_id) s.user_id, s.expires_at AS last_expiry, s.started_at
    FROM sub s
    ORDER BY s.user_id, s.expires_at DESC, s.started_at DESC
  ),
  ev AS (
    -- (metric, 시각, 앱 여부, 양) — 건수는 양 1, 매출은 금액
    SELECT 'signups'::text AS m, u.created_at AS ts, admin_signup_is_app(u.id, u.created_at) AS is_app, 1::bigint AS amt
    FROM users u CROSS JOIN ex WHERE u.id <> ALL(ex.ids)
    UNION ALL
    SELECT 'tarot', created_at, is_app, 1 FROM rd
    WHERE consultation_type = 'tarot' AND (emotion_tag IS NULL OR emotion_tag NOT LIKE 'fortune:%')
    UNION ALL
    SELECT 'fortune', created_at, is_app, 1 FROM rd WHERE emotion_tag LIKE 'fortune:%'
    UNION ALL
    SELECT 'readings', created_at, is_app, 1 FROM rd
    UNION ALL
    SELECT bm.k, bm.created_at, admin_event_is_app(bm.user_id, bm.created_at), 1
    FROM bm CROSS JOIN ex WHERE bm.user_id <> ALL(ex.ids)
    UNION ALL
    SELECT 'revenue', p.created_at, p.pg_provider IN ('apple', 'google'), p.amount_won::bigint
    FROM payments p CROSS JOIN ex
    WHERE p.status = 'completed' AND (p.user_id IS NULL OR p.user_id <> ALL(ex.ids))
    UNION ALL
    SELECT 'sub_started', s.started_at, admin_event_is_app(s.user_id, s.started_at), 1
    FROM sub s WHERE s.started_at >= p_win7
  ),
  wanted (m, w, since, until) AS (
    VALUES
      ('signups', 'today', p_today, NULL::timestamptz), ('signups', 'yesterday', p_yesterday, p_today), ('signups', 'all', NULL, NULL),
      ('tarot', 'today', p_today, NULL), ('tarot', 'yesterday', p_yesterday, p_today),
      ('fortune', 'today', p_today, NULL), ('fortune', 'yesterday', p_yesterday, p_today),
      ('bm_report', 'today', p_today, NULL), ('bm_report', 'yesterday', p_yesterday, p_today),
      ('bm_card', 'today', p_today, NULL), ('bm_card', 'yesterday', p_yesterday, p_today),
      ('bm_pair', 'today', p_today, NULL), ('bm_pair', 'yesterday', p_yesterday, p_today),
      ('readings', 'all', NULL, NULL),
      ('revenue', 'today', p_today, NULL), ('revenue', 'yesterday', p_yesterday, p_today), ('revenue', 'all', NULL, NULL),
      ('sub_started', 'today', p_today, NULL), ('sub_started', 'last7', p_win7, NULL)
  )
  SELECT w.m, w.w,
         COALESCE(sum(ev.amt) FILTER (WHERE NOT ev.is_app), 0)::BIGINT,
         COALESCE(sum(ev.amt) FILTER (WHERE ev.is_app), 0)::BIGINT
  FROM wanted w
  LEFT JOIN ev ON ev.m = w.m
             AND (w.since IS NULL OR ev.ts >= w.since)
             AND (w.until IS NULL OR ev.ts < w.until)
  GROUP BY w.m, w.w
  UNION ALL
  -- 🔴 count(l.user_id) — LEFT JOIN 이라 만료자가 없는 창에도 NULL 한 행이 붙는다. count(*) 면 그 행이
  --    (판정 함수가 NULL 을 웹으로 돌려) 웹 1명으로 세진다(인라인 대조에서 실제로 잡힘).
  SELECT 'sub_expired', x.w,
         count(l.user_id) FILTER (WHERE NOT admin_event_is_app(l.user_id, l.started_at))::BIGINT,
         count(l.user_id) FILTER (WHERE admin_event_is_app(l.user_id, l.started_at))::BIGINT
  FROM (VALUES ('today', p_today), ('last7', p_win7)) AS x(w, since)
  LEFT JOIN sub_last l ON l.last_expiry >= x.since AND l.last_expiry < now()
  GROUP BY x.w
  UNION ALL
  SELECT 'sub_active', 'now',
         count(*) FILTER (WHERE NOT admin_event_is_app(l.user_id, l.started_at))::BIGINT,
         count(*) FILTER (WHERE admin_event_is_app(l.user_id, l.started_at))::BIGINT
  FROM sub_last l
  WHERE l.last_expiry > now();
$$;

-- AGENTS.md: 새 함수는 PUBLIC·anon·authenticated 회수 + service_role 만. 보조 함수 둘도 같다
-- (SECURITY DEFINER 는 아니지만 page_views 를 읽는 경로를 열어 둘 이유가 없다).
REVOKE EXECUTE ON FUNCTION admin_event_is_app(UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION admin_signup_is_app(UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION admin_dashboard_platform(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_event_is_app(UUID, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION admin_signup_is_app(UUID, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION admin_dashboard_platform(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) TO service_role;
