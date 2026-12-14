-- 어드민 대시보드 '앱 / 웹' 표의 '앱 받기 누른 사람' 칸 — 웹(폰)의 '앱 받기'를 누른 사람 수.
-- 설계 docs/superpowers/specs/2026-12-14-웹-앱받기-배너-design.md 4-6.
--
-- 원본: ui_events 의 event = 'app_install_clicked', meta = {slot, os}
--   slot = web_home(홈 띠) | web_tarot_result(타로 결과) | web_fortune_result(운세 리포트 결과)
--   os   = ios | android
-- 창: [p_since, p_until) — p_until 이 NULL 이면 끝 없음. admin_platform_summary(20261214050000)와 같은 모양으로
--     대시보드가 오늘 · 어제 · 최근 7일 세 번 부른다.
-- 사람 = 브라우저 단위: coalesce(anon_id, user_id::text) 를 중복 없이 센다. 같은 사람이 인스타 안 브라우저와
--     사파리에서 누르면 둘로 센다.
-- 칸: ios · android = meta os 별 / total = 모두(os·slot 이 비거나 모르는 값인 행도 여기엔 든다) /
--     web_home · web_tarot_result · web_fortune_result = meta slot 별.
-- 어드민 제외: 비로그인 행(user_id NULL)이 빠지지 않게 NULL 을 먼저 통과시킨다(3값 논리, AGENTS.md).
-- 집계에 GROUP BY 가 없어 값이 없어도 늘 한 행(0)이 나온다.
CREATE OR REPLACE FUNCTION admin_app_install_clicks(
  p_since TIMESTAMPTZ, p_until TIMESTAMPTZ, p_exclude UUID[]
)
RETURNS TABLE (
  ios BIGINT, android BIGINT, total BIGINT,
  web_home BIGINT, web_tarot_result BIGINT, web_fortune_result BIGINT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH ex AS (SELECT COALESCE(p_exclude, '{}'::uuid[]) AS ids),
  c AS (
    SELECT coalesce(e.anon_id, e.user_id::text) AS person,
           e.meta->>'os' AS os,
           e.meta->>'slot' AS slot
    FROM ui_events e CROSS JOIN ex
    WHERE e.event = 'app_install_clicked'
      AND e.created_at >= p_since
      AND (p_until IS NULL OR e.created_at < p_until)
      AND (e.user_id IS NULL OR e.user_id <> ALL(ex.ids))
  )
  SELECT (count(DISTINCT c.person) FILTER (WHERE c.os = 'ios'))::BIGINT,
         (count(DISTINCT c.person) FILTER (WHERE c.os = 'android'))::BIGINT,
         (count(DISTINCT c.person))::BIGINT,
         (count(DISTINCT c.person) FILTER (WHERE c.slot = 'web_home'))::BIGINT,
         (count(DISTINCT c.person) FILTER (WHERE c.slot = 'web_tarot_result'))::BIGINT,
         (count(DISTINCT c.person) FILTER (WHERE c.slot = 'web_fortune_result'))::BIGINT
  FROM c;
$$;

-- AGENTS.md: 새 SECURITY DEFINER 함수는 PUBLIC·anon·authenticated 셋 다 회수 + service_role 만.
REVOKE EXECUTE ON FUNCTION admin_app_install_clicks(TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_app_install_clicks(TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) TO service_role;
