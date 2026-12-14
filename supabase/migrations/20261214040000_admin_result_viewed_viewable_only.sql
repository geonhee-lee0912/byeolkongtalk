-- admin_layer1_guard — 1층 가드레일 '결과 열람'의 분모에서 결과 화면이 원래 없는 첫 리딩을 뺀다.
--
-- 🔴 무엇이 틀렸나 — 이 지표는 "코호트의 첫 리딩이 유료인 사람 중 그 첫 리딩을 결과 화면에서 열었나"
--    인데, 첫 리딩이 **결과 화면이 원래 없는 종류**여도 분모에 넣었다. 그 사람은 분자에 들어갈 길이
--    구조적으로 없어서(아래 둘은 열람 POST `/api/readings/[id]` 를 부르지 않는다) 숫자가 그만큼 깎인다.
--    · `/fortune` 원샷 리포트(`emotion_tag` 가 'fortune:' 로 시작) — `/fortune/result` 는 GET 만 한다
--    · 연애 상담·연애 시뮬(`relationship` · `relationship_sim`) — result 라우트 자체가 없다
--    판정은 2층 리딩 표의 `lib/admin/reading-rows.ts`(viewed:false)와 같은 기준이다.
--    운영 실측(읽기 전용)에서 사주 운세 리포트가 첫 유료 리딩인 가입자 때문에 '결과 열람'이
--    상담만 셀 때보다 낮게 나오는 것을 확인했다.
--
-- ⚠️ 바꾸는 건 result_viewed 두 줄(분자·분모)뿐이다. first_reading CTE 는 first_reading_rate 도 쓰므로
--    **행 고르기(DISTINCT ON·ORDER BY)는 그대로** 두고 판정 칸 하나만 더한다 — 첫 리딩 비율은 안 바뀐다.
--    첫 리딩이 리포트인 사람은 "그 뒤의 첫 상담"으로 갈아 끼우지 않고 분모에서 **뺀다**(지표가 묻는 건
--    첫 리딩의 결과 열람이고, 갈아 끼우면 첫 리딩 비율과 서로 다른 '첫 리딩'을 말하게 된다).
-- ⚠️ 3층 `admin_roadmap_kpi` 의 viewed_pct 도 같은 오염이 있지만 고치지 않는다 — 그 함수는 배포 전에
--    고정한 판정 정의라 산식을 바꾸려면 베이스라인부터 다시 잡아야 한다(그 파일 상단 주석).
-- ⚠️ 시그니처·반환 모양은 그대로라 앱 코드는 바뀌지 않는다(`lib/admin/layer1.ts`).
CREATE OR REPLACE FUNCTION admin_layer1_guard(
  p_since TIMESTAMPTZ,
  p_until TIMESTAMPTZ,
  p_exclude UUID[]
)
RETURNS TABLE (metric TEXT, num BIGINT, den BIGINT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH coh AS (
    SELECT u.id
    FROM users u
    WHERE u.created_at >= p_since
      AND (p_until IS NULL OR u.created_at < p_until)
      AND u.id <> ALL(p_exclude)
  ), first_reading AS (
    -- 유저당 첫 리딩 1행. DISTINCT ON 은 ORDER BY 의 선두가 파티션 키여야 한다.
    -- 타이브레이커 r.id — (user_id, created_at) 동률이면 실행마다 다른 행이 뽑힌다.
    --   현재 prod 에 동률 0건이지만, 한 트랜잭션에서 리딩 2건을 만드는 경로가 생기면
    --   now() 가 고정값이라 바로 재현된다.
    SELECT DISTINCT ON (r.user_id) r.user_id, r.stars_spent, r.result_viewed_at,
           -- 결과 화면이 원래 없는 리딩 — 열람을 찍을 길이 없다(파일 상단 주석).
           -- emotion_tag 는 NULL 이 될 수 있어 COALESCE 로 false 를 명시한다(3값 논리 함정).
           -- consultation_type 은 NOT NULL 이라 IN 이 NULL 을 내지 않는다.
           (COALESCE(r.emotion_tag LIKE 'fortune:%', false)
            OR r.consultation_type IN ('relationship', 'relationship_sim')) AS no_result_page
    FROM readings r
    JOIN coh ON coh.id = r.user_id
    ORDER BY r.user_id, r.created_at, r.id
  ), login_reach AS (
    -- /login 을 본 비봇 anon. 어드민 제외를 걸지 않는다 — 분모가 anon 단위라 판별이 불가능하고,
    -- 분자에만 걸면 비율이 구조적으로 낮아진다(같은 규칙을 양쪽에 거는 쪽을 택했다).
    SELECT DISTINCT pv.anon_id
    FROM page_views pv
    WHERE pv.path = '/login'
      AND pv.anon_id IS NOT NULL
      AND NOT COALESCE(pv.is_bot, false)
      AND pv.created_at >= p_since
      AND (p_until IS NULL OR pv.created_at < p_until)
  ), login_ok AS (
    SELECT DISTINCT pv.anon_id
    FROM page_views pv
    JOIN login_reach lr ON lr.anon_id = pv.anon_id
    WHERE pv.user_id IS NOT NULL
      AND NOT COALESCE(pv.is_bot, false)
      AND pv.created_at >= p_since
      AND (p_until IS NULL OR pv.created_at < p_until)
  ), checkout_started AS (
    SELECT DISTINCT e.user_id
    FROM ui_events e
    WHERE e.event = 'recharge_payment_started'
      AND e.user_id IS NOT NULL
      AND e.created_at >= p_since
      AND (p_until IS NULL OR e.created_at < p_until)
      AND e.user_id <> ALL(p_exclude)
  ), checkout_done AS (
    SELECT cs.user_id
    FROM checkout_started cs
    WHERE EXISTS (
      SELECT 1 FROM payments p
      WHERE p.user_id = cs.user_id
        AND p.status = 'completed'
        AND p.created_at >= p_since
        AND (p_until IS NULL OR p.created_at < p_until)
    )
  ), error_classes AS (
    -- 그룹 키는 /admin/errors 화면과 같은 규칙: fingerprint, 없으면 행 자체가 한 그룹.
    SELECT COALESCE(e.fingerprint, e.id::text) AS k, MIN(e.created_at) AS first_at
    FROM error_logs e
    WHERE e.level = 'error'
    GROUP BY 1
  )
  SELECT 'first_reading_rate'::TEXT,
         -- first_reading 은 코호트의 첫 리딩을 유저당 1행 담으므로 COUNT(*) 이 곧 "리딩 1건
         -- 이상인 코호트 수" 다. EXISTS 재조회와 값이 같음을 prod 대조로 확인했다(둘 다 779).
         (SELECT COUNT(*) FROM first_reading)::BIGINT,
         (SELECT COUNT(*) FROM coh)::BIGINT
  UNION ALL
  SELECT 'result_viewed'::TEXT,
         (SELECT COUNT(result_viewed_at) FROM first_reading WHERE stars_spent > 0 AND NOT no_result_page)::BIGINT,
         (SELECT COUNT(*) FROM first_reading WHERE stars_spent > 0 AND NOT no_result_page)::BIGINT
  UNION ALL
  SELECT 'login_success_rate'::TEXT,
         (SELECT COUNT(*) FROM login_ok)::BIGINT,
         (SELECT COUNT(*) FROM login_reach)::BIGINT
  UNION ALL
  SELECT 'checkout_completion'::TEXT,
         (SELECT COUNT(*) FROM checkout_done)::BIGINT,
         (SELECT COUNT(*) FROM checkout_started)::BIGINT
  UNION ALL
  SELECT 'new_error_classes'::TEXT,
         (SELECT COUNT(*) FROM error_classes WHERE first_at >= now() - INTERVAL '24 hours')::BIGINT,
         0::BIGINT
  UNION ALL
  SELECT 'unreviewed_sensitive'::TEXT,
         (SELECT COUNT(*) FROM sensitive_alerts WHERE reviewed_at IS NULL)::BIGINT,
         0::BIGINT;
$$;

REVOKE ALL ON FUNCTION admin_layer1_guard(TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_layer1_guard(TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) TO service_role;
