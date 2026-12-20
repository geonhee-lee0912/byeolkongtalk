# 어드민 대시보드 '앱 처음 연 기기' 줄 — 앱 받기 줄 아래에 오늘·어제·7일(아이폰·안드), DB 함수 먼저(운영자 12-19)

- 마지막 갱신: 2026-12-20 · 자리: 로컬 워크트리(`.claude/worktrees/referral-admin`)

## 목표
대시보드(`/admin`) '오늘' 칸 아래 '앱 받기 누른 사람' 줄 바로 밑에 **앱 처음 연 기기** 줄을 넣는다: 오늘 N(아이폰 · 안드) · 어제 N · 7일 N.
- 기기 = 앱 안 방문 기록(`page_views.browser_env='app'`)의 브라우저 ID(`anon_id`). 그 ID 가 앱에서 **처음** 보인 때가 창 안이면 1대.
- 설치하고 한 번도 안 연 기기는 안 센다. 앱을 지웠다 다시 깔면 새 기기로 센다. 어디서 와서 깔았는지는 모른다(그건 스토어 콘솔).
- 어드민이 한 번이라도 로그인한 기기는 뺀다.

## 지금 상태
- 브랜치를 dev 에서 땄다. 아직 코드 없음.

## 다음 할 일
- [어디서든] 집계 함수 마이그레이션 + 정적 검사 테스트(`lib/admin/app-install-clicks-migration.test.ts` 모양)
- [로컬에서] 함수 본문을 운영·dev 에 읽기 전용으로 인라인 실행해 보기(AGENTS: 적용 전 운영에서 실행)
- [어디서든] 대시보드 줄 코드·테스트(`lib/admin/platform.ts` · `lib/admin/daily-load.ts` · `app/admin/page.tsx` · `lib/admin/dashboard-layout.test.ts`)
- [어디서든] 마이그레이션만 담은 PR 먼저(브랜치 `claude/app-first-open-db`) → 머지·Supabase 성공 확인 → 화면 PR

## 확인 못 한 것
- 없음(시작 전)

## 건드리면 안 되는 것
- 기존 '앱 받기' 집계·줄(그대로 둔다) · 다른 칸 순서
