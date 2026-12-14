-- 어드민 대시보드 '오늘' 앱 숫자를 iOS·안드로이드로 나눈다 (2026-12-14, 운영자)
--
-- 1) page_views.app_os — 앱 웹뷰 UA 꼬리(`ByeolkongApp/<버전> (ios|android)`)의 OS. 'ios' | 'android' | NULL.
--    browser_env='app' 인 행에만 채운다(/api/pv). 이 칸이 생기기 전의 앱 행은 NULL = 'OS 모름'.
--    값 제한(CHECK)은 두지 않는다 — 어긋난 값이 오면 방문 기록 insert 가 통째로 실패하는데, 그게 더 나쁘다.
--    NULL 기본값·DEFAULT 없음이라 표를 다시 쓰지 않는다(카탈로그만 바뀜).
-- 2) admin_event_app_os · admin_signup_app_os — 기존 admin_event_is_app · admin_signup_is_app(20261129000000)과
--    같은 방문을 골라 OS 를 돌려준다: 웹(또는 방문 기록 없음) = NULL, 앱 = 'ios'·'android', OS 칸 생기기 전 앱 = 'unknown'.
--    즉 이 보조 함수의 결과가 NULL 인 경우 = 옛 is_app 이 false 인 경우다(⚠️ page_views.app_os 칸이 NULL 이라고 웹이 아니다 —
--    칸 생기기 전 앱 방문도 NULL 이다. 앱 여부는 늘 browser_env 로 본다). 옛 두 함수는 이제 아무 RPC 도 안 부르지만 지우지 않는다.
-- 3) admin_dashboard_platform — 반환에 ios·android 열을 덧붙인다. web·app 열은 정의 그대로(앱 = ios + android + 모름).
--    매출은 결제 수단: apple = ios, google = android.
-- 4) admin_platform_summary — 반환 끝에 uv_ios·uv_android·pv_ios·pv_android 를 덧붙인다. 나머지 열·정의 그대로.
--
-- 3)·4)는 반환 열이 바뀌어 CREATE OR REPLACE 가 안 된다 → DROP 후 CREATE. 기존 열 이름·뜻은 그대로라
-- 이 마이그레이션만 먼저 나가고 화면 코드가 늦어도 지금 화면은 그대로 돈다(화면은 열 이름으로 읽는다).
-- 🔴 /api/pv 가 app_os 를 쓰는 코드는 이 마이그레이션 **뒤에** 올린다 — 칸이 없을 때 insert 하면 방문 기록이 빠진다.

ALTER TABLE page_views ADD COLUMN IF NOT EXISTS app_os TEXT;

CREATE OR REPLACE FUNCTION admin_event_app_os(p_user UUID, p_at TIMESTAMPTZ)
RETURNS TEXT
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE WHEN pv.browser_env = 'app' THEN COALESCE(pv.app_os, 'unknown') END
  FROM page_views pv
  WHERE pv.user_id = p_user
    AND pv.is_bot = false
    AND pv.created_at > p_at - INTERVAL '30 minutes'
    AND pv.created_at <= p_at + INTERVAL '1 minute'
  ORDER BY abs(extract(epoch FROM pv.created_at - p_at))
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION admin_signup_app_os(p_user UUID, p_at TIMESTAMPTZ)
RETURNS TEXT
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE WHEN pv.browser_env = 'app' THEN COALESCE(pv.app_os, 'unknown') END
  FROM page_views pv
  WHERE pv.user_id = p_user
    AND pv.is_bot = false
    AND pv.created_at >= p_at
    AND pv.created_at < p_at + INTERVAL '24 hours'
  ORDER BY pv.created_at
  LIMIT 1;
$$;

DROP FUNCTION IF EXISTS admin_dashboard_platform(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, UUID[]);

CREATE FUNCTION admin_dashboard_platform(
  p_today TIMESTAMPTZ, p_yesterday TIMESTAMPTZ, p_win7 TIMESTAMPTZ, p_exclude UUID[]
)
RETURNS TABLE (metric TEXT, win TEXT, web BIGINT, app BIGINT, ios BIGINT, android BIGINT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH ex AS (SELECT COALESCE(p_exclude, '{}'::uuid[]) AS ids),
  rd AS (
    SELECT r.created_at, r.consultation_type, r.emotion_tag,
           admin_event_app_os(r.user_id, r.created_at) AS os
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
    SELECT DISTINCT ON (s.user_id) s.user_id, s.expires_at AS last_expiry, s.started_at,
           admin_event_app_os(s.user_id, s.started_at) AS os
    FROM sub s
    ORDER BY s.user_id, s.expires_at DESC, s.started_at DESC
  ),
  ev AS (
    -- (metric, 시각, 앱 OS, 양) — 웹이면 os NULL. 건수는 양 1, 매출은 금액
    SELECT 'signups'::text AS m, u.created_at AS ts, admin_signup_app_os(u.id, u.created_at) AS os, 1::bigint AS amt
    FROM users u CROSS JOIN ex WHERE u.id <> ALL(ex.ids)
    UNION ALL
    SELECT 'tarot', created_at, os, 1 FROM rd
    WHERE consultation_type = 'tarot' AND (emotion_tag IS NULL OR emotion_tag NOT LIKE 'fortune:%')
    UNION ALL
    SELECT 'saju', created_at, os, 1 FROM rd
    WHERE consultation_type = 'saju' AND (emotion_tag IS NULL OR emotion_tag NOT LIKE 'fortune:%')
    UNION ALL
    SELECT 'fortune', created_at, os, 1 FROM rd WHERE emotion_tag LIKE 'fortune:%'
    UNION ALL
    SELECT 'readings', created_at, os, 1 FROM rd
    UNION ALL
    SELECT bm.k, bm.created_at, admin_event_app_os(bm.user_id, bm.created_at), 1
    FROM bm CROSS JOIN ex WHERE bm.user_id <> ALL(ex.ids)
    UNION ALL
    SELECT 'revenue', p.created_at,
           CASE p.pg_provider WHEN 'apple' THEN 'ios' WHEN 'google' THEN 'android' END,
           p.amount_won::bigint
    FROM payments p CROSS JOIN ex
    WHERE p.status = 'completed' AND (p.user_id IS NULL OR p.user_id <> ALL(ex.ids))
    UNION ALL
    SELECT 'sub_started', s.started_at, admin_event_app_os(s.user_id, s.started_at), 1
    FROM sub s WHERE s.started_at >= p_win7
  ),
  wanted (m, w, since, until) AS (
    VALUES
      ('signups', 'today', p_today, NULL::timestamptz), ('signups', 'yesterday', p_yesterday, p_today), ('signups', 'all', NULL, NULL),
      ('tarot', 'today', p_today, NULL), ('tarot', 'yesterday', p_yesterday, p_today),
      ('saju', 'today', p_today, NULL), ('saju', 'yesterday', p_yesterday, p_today),
      ('fortune', 'today', p_today, NULL), ('fortune', 'yesterday', p_yesterday, p_today),
      ('bm_report', 'today', p_today, NULL), ('bm_report', 'yesterday', p_yesterday, p_today),
      ('bm_card', 'today', p_today, NULL), ('bm_card', 'yesterday', p_yesterday, p_today),
      ('bm_pair', 'today', p_today, NULL), ('bm_pair', 'yesterday', p_yesterday, p_today),
      ('readings', 'all', NULL, NULL),
      ('revenue', 'today', p_today, NULL), ('revenue', 'yesterday', p_yesterday, p_today), ('revenue', 'all', NULL, NULL),
      ('sub_started', 'today', p_today, NULL), ('sub_started', 'last7', p_win7, NULL)
  )
  -- LEFT JOIN 으로 붙은 빈 행은 os·amt 가 둘 다 NULL — amt 가 NULL 이라 웹 합에 0 으로만 든다
  SELECT w.m, w.w,
         COALESCE(sum(ev.amt) FILTER (WHERE ev.os IS NULL), 0)::BIGINT,
         COALESCE(sum(ev.amt) FILTER (WHERE ev.os IS NOT NULL), 0)::BIGINT,
         COALESCE(sum(ev.amt) FILTER (WHERE ev.os = 'ios'), 0)::BIGINT,
         COALESCE(sum(ev.amt) FILTER (WHERE ev.os = 'android'), 0)::BIGINT
  FROM wanted w
  LEFT JOIN ev ON ev.m = w.m
             AND (w.since IS NULL OR ev.ts >= w.since)
             AND (w.until IS NULL OR ev.ts < w.until)
  GROUP BY w.m, w.w
  UNION ALL
  -- 🔴 count(l.user_id) — LEFT JOIN 이라 만료자가 없는 창에도 NULL 한 행이 붙는다. count(*) 면 그 행이
  --    (os 가 NULL 이라) 웹 1명으로 세진다(인라인 대조에서 실제로 잡힘).
  SELECT 'sub_expired', x.w,
         count(l.user_id) FILTER (WHERE l.os IS NULL)::BIGINT,
         count(l.user_id) FILTER (WHERE l.os IS NOT NULL)::BIGINT,
         count(l.user_id) FILTER (WHERE l.os = 'ios')::BIGINT,
         count(l.user_id) FILTER (WHERE l.os = 'android')::BIGINT
  FROM (VALUES ('today', p_today), ('last7', p_win7)) AS x(w, since)
  LEFT JOIN sub_last l ON l.last_expiry >= x.since AND l.last_expiry < now()
  GROUP BY x.w
  UNION ALL
  SELECT 'sub_active', 'now',
         count(*) FILTER (WHERE l.os IS NULL)::BIGINT,
         count(*) FILTER (WHERE l.os IS NOT NULL)::BIGINT,
         count(*) FILTER (WHERE l.os = 'ios')::BIGINT,
         count(*) FILTER (WHERE l.os = 'android')::BIGINT
  FROM sub_last l
  WHERE l.last_expiry > now();
$$;

DROP FUNCTION IF EXISTS admin_platform_summary(TIMESTAMPTZ, TIMESTAMPTZ, UUID[]);

-- 기간 한 행. 집계에 GROUP BY 가 없어 값이 없어도 늘 한 행(0)이 나온다. 정의는 20261128000000 머리말 그대로,
-- 끝 4열만 새것: 앱 방문을 OS 로(OS 칸 생기기 전 앱 방문은 어느 쪽에도 안 든다 — uv_app 과 차이 = 모름).
CREATE FUNCTION admin_platform_summary(p_since TIMESTAMPTZ, p_until TIMESTAMPTZ, p_exclude UUID[])
RETURNS TABLE (
  uv_app BIGINT, uv_web BIGINT, pv_app BIGINT, pv_web BIGINT,
  signups_app BIGINT, signups_web BIGINT, signups_unknown BIGINT,
  pay_toss BIGINT, pay_apple BIGINT, pay_google BIGINT,
  won_toss BIGINT, won_apple BIGINT, won_google BIGINT,
  uv_ios BIGINT, uv_android BIGINT, pv_ios BIGINT, pv_android BIGINT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH ex AS (SELECT COALESCE(p_exclude, '{}'::uuid[]) AS ids),
  v AS (
    SELECT count(DISTINCT pv.anon_id) FILTER (WHERE pv.browser_env = 'app') AS uv_app,
           count(DISTINCT pv.anon_id) FILTER (WHERE pv.browser_env IS DISTINCT FROM 'app') AS uv_web,
           count(*) FILTER (WHERE pv.browser_env = 'app') AS pv_app,
           count(*) FILTER (WHERE pv.browser_env IS DISTINCT FROM 'app') AS pv_web,
           count(DISTINCT pv.anon_id) FILTER (WHERE pv.browser_env = 'app' AND pv.app_os = 'ios') AS uv_ios,
           count(DISTINCT pv.anon_id) FILTER (WHERE pv.browser_env = 'app' AND pv.app_os = 'android') AS uv_android,
           count(*) FILTER (WHERE pv.browser_env = 'app' AND pv.app_os = 'ios') AS pv_ios,
           count(*) FILTER (WHERE pv.browser_env = 'app' AND pv.app_os = 'android') AS pv_android
    FROM page_views pv CROSS JOIN ex
    WHERE pv.created_at >= p_since
      AND (p_until IS NULL OR pv.created_at < p_until)
      AND pv.is_bot = false
      AND (pv.user_id IS NULL OR pv.user_id <> ALL(ex.ids))
  ),
  s AS (
    SELECT count(*) FILTER (WHERE f.found AND f.browser_env = 'app') AS signups_app,
           count(*) FILTER (WHERE f.found AND f.browser_env IS DISTINCT FROM 'app') AS signups_web,
           count(*) FILTER (WHERE f.found IS NULL) AS signups_unknown
    FROM users u
    CROSS JOIN ex
    LEFT JOIN LATERAL (
      SELECT true AS found, pv.browser_env
      FROM page_views pv
      WHERE pv.user_id = u.id
        AND pv.is_bot = false
        AND pv.created_at >= u.created_at
        AND pv.created_at < u.created_at + INTERVAL '24 hours'
      ORDER BY pv.created_at
      LIMIT 1
    ) f ON true
    WHERE u.created_at >= p_since
      AND (p_until IS NULL OR u.created_at < p_until)
      AND u.id <> ALL(ex.ids)
  ),
  p AS (
    SELECT count(*) FILTER (WHERE p.pg_provider = 'tosspayments') AS pay_toss,
           count(*) FILTER (WHERE p.pg_provider = 'apple') AS pay_apple,
           count(*) FILTER (WHERE p.pg_provider = 'google') AS pay_google,
           COALESCE(sum(p.amount_won) FILTER (WHERE p.pg_provider = 'tosspayments'), 0) AS won_toss,
           COALESCE(sum(p.amount_won) FILTER (WHERE p.pg_provider = 'apple'), 0) AS won_apple,
           COALESCE(sum(p.amount_won) FILTER (WHERE p.pg_provider = 'google'), 0) AS won_google
    FROM payments p CROSS JOIN ex
    WHERE p.status = 'completed'
      AND p.created_at >= p_since
      AND (p_until IS NULL OR p.created_at < p_until)
      AND (p.user_id IS NULL OR p.user_id <> ALL(ex.ids))
  )
  SELECT v.uv_app::BIGINT, v.uv_web::BIGINT, v.pv_app::BIGINT, v.pv_web::BIGINT,
         s.signups_app::BIGINT, s.signups_web::BIGINT, s.signups_unknown::BIGINT,
         p.pay_toss::BIGINT, p.pay_apple::BIGINT, p.pay_google::BIGINT,
         p.won_toss::BIGINT, p.won_apple::BIGINT, p.won_google::BIGINT,
         v.uv_ios::BIGINT, v.uv_android::BIGINT, v.pv_ios::BIGINT, v.pv_android::BIGINT
  FROM v CROSS JOIN s CROSS JOIN p;
$$;

-- AGENTS.md: 새 함수는 PUBLIC·anon·authenticated 회수 + service_role 만(DROP 후 새로 만든 것도 다시 적는다).
-- 보조 함수 둘은 SECURITY DEFINER 는 아니지만 page_views 를 읽는 경로를 열어 둘 이유가 없다.
REVOKE EXECUTE ON FUNCTION admin_event_app_os(UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION admin_signup_app_os(UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION admin_dashboard_platform(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION admin_platform_summary(TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_event_app_os(UUID, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION admin_signup_app_os(UUID, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION admin_dashboard_platform(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) TO service_role;
GRANT EXECUTE ON FUNCTION admin_platform_summary(TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) TO service_role;
