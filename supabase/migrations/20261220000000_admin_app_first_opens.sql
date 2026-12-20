-- 어드민 대시보드 '오늘' 칸 아래 '앱 처음 연 기기' 줄 — 앱을 설치하고 처음 연 기기 수(운영자 2026-12-19).
-- '앱 받기 누른 사람'(admin_app_install_clicks, 20261214060000) 줄 바로 아래에 놓는다.
--
-- 기기 = 앱 웹뷰의 방문 기록(page_views.browser_env = 'app')에 남는 브라우저 ID(anon_id).
--   앱을 깔면 웹뷰가 새 쿠키로 시작해 새 anon_id 를 받으므로, 그 ID 가 앱에서 **처음** 보인 때 = 설치 뒤 첫 실행.
--   창 [p_since, p_until) 안에 앱 방문이 있고 p_since 전에는 앱 방문이 없는 ID 만 센다.
--   (창 뒤 방문은 상관없다 — 처음 본 때가 창 안인지만 본다)
-- 한계(화면 설명과 같다): 깔고 한 번도 안 연 기기는 안 센다 · 지웠다 다시 깔면 새 기기로 센다 ·
--   어디서 와서 깔았는지는 모른다(그건 스토어 콘솔의 캠페인 숫자).
-- 기종: 앱 방문의 app_os(20261214050000). 그 칸이 생기기 전 방문만 있는 기기는 기종 모름 — total 에만 든다.
-- 어드민 제외: 그 기기(anon_id)에서 어드민이 한 번이라도 로그인했으면 뺀다. 비로그인 기기는 user_id 가 NULL 이라
--   a.user_id = ANY(...) 가 참이 되지 않으므로 그대로 센다.
-- 창마다 한 번씩 부른다(오늘 · 어제 · 최근 7일) — admin_app_install_clicks 와 같은 모양.
-- 후보는 창 안 앱 방문만 created_at 색인으로 고르고, 앞선 방문·어드민 여부는 anon_id 색인으로 확인한다
-- (page_views 전체를 훑지 않는다).
-- 집계에 GROUP BY 가 없어 값이 없어도 늘 한 행(0)이 나온다.
CREATE OR REPLACE FUNCTION admin_app_first_opens(
  p_since TIMESTAMPTZ, p_until TIMESTAMPTZ, p_exclude UUID[]
)
RETURNS TABLE (
  ios BIGINT, android BIGINT, total BIGINT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH ex AS (SELECT COALESCE(p_exclude, '{}'::uuid[]) AS ids),
  c AS (
    SELECT v.anon_id, max(v.app_os) AS os
    FROM page_views v
    WHERE v.browser_env = 'app'
      AND v.anon_id IS NOT NULL
      AND v.created_at >= p_since
      AND (p_until IS NULL OR v.created_at < p_until)
    GROUP BY v.anon_id
  )
  SELECT (count(*) FILTER (WHERE c.os = 'ios'))::BIGINT,
         (count(*) FILTER (WHERE c.os = 'android'))::BIGINT,
         (count(*))::BIGINT
  FROM c CROSS JOIN ex
  WHERE NOT EXISTS (
          SELECT 1 FROM page_views b
          WHERE b.anon_id = c.anon_id AND b.browser_env = 'app' AND b.created_at < p_since
        )
    AND NOT EXISTS (
          SELECT 1 FROM page_views a
          WHERE a.anon_id = c.anon_id AND a.user_id = ANY(ex.ids)
        );
$$;

-- AGENTS.md: 새 SECURITY DEFINER 함수는 PUBLIC·anon·authenticated 셋 다 회수 + service_role 만.
REVOKE EXECUTE ON FUNCTION admin_app_first_opens(TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_app_first_opens(TIMESTAMPTZ, TIMESTAMPTZ, UUID[]) TO service_role;
