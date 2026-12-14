-- 사주톡 깊이 셋 (설계 docs/superpowers/specs/2026-12-12-고민-상담-탭-사주톡-design.md §6).
-- 옛 4종은 지난 상담 기록용으로 남긴다. 새 테이블·함수·권한 변경 없음.
-- 제약 이름은 prod·dev 모두 readings_saju_product_check 로 확인(2026-12-13, 읽기 전용 조회).
ALTER TABLE readings DROP CONSTRAINT IF EXISTS readings_saju_product_check;
ALTER TABLE readings ADD CONSTRAINT readings_saju_product_check
  CHECK (saju_product IN ('today_letters','nature','choice','good_days','talk_light','talk_timing','talk_deep'));
