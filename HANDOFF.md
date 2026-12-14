# 어드민 '결과 열람'에서 결과 화면 없는 첫 리딩 빼기

- 마지막 갱신: 2026-12-14 · 자리: 로컬(Claude, 워크트리 `.claude/worktrees/result-viewed-report`)

## 목표
1층 가드레일 '결과 열람'의 분모에 결과 화면이 원래 없는 첫 리딩(사주 운세 리포트 · 연애 상담·시뮬)이 섞여 숫자가 깎이던 것을 바로잡는다. 2층 리딩 표(`lib/admin/reading-rows.ts`)와 같은 기준.

## 지금 상태
- 마이그레이션 `supabase/migrations/20261214040000_admin_result_viewed_viewable_only.sql` — `admin_layer1_guard` 를 통째로 다시 정의, 바뀐 건 first_reading 에 판정 칸 하나 + result_viewed 분자·분모 두 줄. REVOKE 3종·service_role GRANT 그대로.
- 운영 읽기 전용으로 옛 본문과 새 본문을 인라인해 같은 창 3개(최근 7일·30일·전체)로 대조: result_viewed 분모만 줄고 분자와 나머지 지표 5개는 같음.
- `lib/admin-metrics.ts` 결과 열람 정의·주의 문구를 새 정의로. 시그니처가 그대로라 앱 코드는 안 바뀐다.

## 다음 할 일
1. [어디서든] PR 을 dev 로 → 반대편 리뷰 → 운영자 머지(마이그레이션이라 승인 대상).
2. [어디서든] dev 머지 뒤 Supabase 체크 success 확인.

## 확인 못 한 것
- 어드민 화면에서 바뀐 문구를 직접 보지 않았다(문자열만 바뀜).
- 로컬 타입 검사는 앱 결제 라이브러리가 로컬 node_modules 에 없어 그 파일만 실패 — CI 로 확인.

## 건드리면 안 되는 것
- 3층 `admin_roadmap_kpi` 의 결과 열람 — 고정한 판정 정의라 같은 오염이 있어도 그대로 둔다(그 파일 상단 주석).
