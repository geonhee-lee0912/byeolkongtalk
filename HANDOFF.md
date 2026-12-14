# HANDOFF — 어드민 대시보드 '오늘' 앱 숫자 iOS·안드로이드로 나누기

- 마지막 갱신: 2026-12-14 · 자리: 로컬(운영자 PC, 워크트리 `.claude/worktrees/app-os-split`)

## 목표
어드민 대시보드 '오늘' 카드 8칸(신규 가입·고민 상담 타로·사주·사주 운세·별마루·매출·UV·PV) 아래 줄을 `웹 n · 앱 n` 에서 `웹 n · iOS n · 안드 n` 으로 나눈다(운영자 12-14 요청·승인). 매출은 결제 수단(애플 = iOS, 구글 = 안드).

## 지금 상태
- 원인: 앱 웹뷰 UA 꼬리(`ByeolkongApp/<버전> (ios|android)`)에 OS 가 있는데 `/api/pv` 는 `page_views.browser_env='app'` 만 남겨 OS 가 버려진다.
- 방법(운영자 승인): `page_views.app_os` 칸 추가 → 대시보드 집계 RPC 두 개(`admin_dashboard_platform`·`admin_platform_summary`)에 `ios`·`android` 열을 **덧붙인다**(기존 `web`·`app` 열 그대로 — 마이그레이션만 먼저 나가도 화면 안 깨짐) → `/api/pv` 가 OS 저장 → 화면.
- 두 PR 로 나눈다: ① 마이그레이션만(브랜치 `claude/app-os-split-db`) ② 이 브랜치(코드·화면). ②가 ①보다 먼저 뜨면 `/api/pv` insert 가 없는 칸 때문에 실패해 방문 기록이 빠진다 — 순서 지킬 것.

## 다음 할 일
1. [어디서든] ① 마이그레이션 PR #185(브랜치 `claude/app-os-split-db`) — 리뷰·운영자 머지 → Supabase dev 적용 확인(`page_views.app_os` 칸·두 RPC 의 ios·android 열)
2. [어디서든] ①이 dev 에 적용된 뒤: 이 브랜치에 origin/dev 합치기 → 마지막 커밋(HANDOFF 삭제·ROADMAP 끝남) → 코드 PR 을 draft 에서 ready 로
3. [로컬에서] 운영 배포는 운영자 go 뒤 ① → ② 순서

## 끝난 것(코드, 이 브랜치)
- `/api/pv` 가 `app_os` 저장(`detectAppOs` — browser_env 와 같은 UA 해석)
- 대시보드 '오늘' 8칸: `웹 n · iOS n · 안드 n`(+ 앱인데 OS 모르는 기록이 있으면 `OS 모름 n`). 누적·구독·'앱 / 웹' 표는 그대로
- 로컬 확인: 타입·전체 테스트 통과(로컬에 없는 애플 결제 라이브러리 테스트 1개 제외), 폰·PC 폭 화면 가로 넘침 없음. dev DB 에 칸이 없을 때 `/api/pv` insert 가 실패하는 것도 실제로 봤다(순서 근거)

## 확인 못 한 것
- 실제 안드로이드·아이폰 앱에서 `app_os` 가 찍히는지(배포 뒤 운영 읽기 조회로 확인)

## 건드리면 안 되는 것
- `browser_env` 값('app')과 그걸 보는 기존 RPC·트래픽 화면 — 그대로 둔다
- 3층·트래픽 화면·'앱 / 웹' 표·누적·구독 칸은 이번 범위 밖(웹·앱 그대로)
