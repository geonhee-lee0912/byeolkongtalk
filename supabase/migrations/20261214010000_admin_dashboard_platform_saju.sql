-- 대시보드 웹/앱 나눠 보기에 '고민 상담 · 사주' 칸을 더한다 (2026-12-14, 운영자)
-- 대시보드 '타로톡' 칸을 고민 상담 · 타로 / 고민 상담 · 사주 두 칸으로 나눈다. 사주 칸의 웹/앱 줄을 위해
-- metric 'saju' (today · yesterday) 하나만 더한다. 나머지 정의·창·어드민 제외는 20261129000000 그대로.
--   saju   readings: consultation_type='saju' AND (emotion_tag IS NULL OR NOT LIKE 'fortune:%')
--          = 사주 대화(saju_talk:*) + 옛 사주 상담. 운세 리포트(fortune:*)는 '사주 운세' 칸이 센다.
--          'fortune:%' 의 % 앞 글자엔 _ 가 없어 LIKE 와일드카드 함정이 없다(tarot 칸과 같은 식).
-- 인자·반환 모양이 같아 CREATE OR REPLACE 로 바꾼다. 이 마이그레이션이 먼저 적용되고 화면 코드는 뒤에 올라간다
-- (화면은 모르는 metric 행을 무시하므로 이 순서가 안전하다).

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
    SELECT 'saju', created_at, is_app, 1 FROM rd
    WHERE consultation_type = 'saju' AND (emotion_tag IS NULL OR emotion_tag NOT LIKE 'fortune:%')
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
      ('saju', 'today', p_today, NULL), ('saju', 'yesterday', p_yesterday, p_today),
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

-- AGENTS.md: SECURITY DEFINER RPC 는 PUBLIC·anon·authenticated 회수 + service_role 만(바꿔도 다시 적는다)
REVOKE EXECUTE ON FUNCTION admin_dashboard_platform(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_dashboard_platform(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) TO service_role;
