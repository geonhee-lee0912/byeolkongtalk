# 친구 초대 어드민 — 새 메뉴 '친구 초대' · 대시보드 한 줄 · 회원 상세 받은 별 (집계 함수 마이그레이션 먼저)

- 마지막 갱신: 2026-12-19 · 자리: 로컬(Claude, 워크트리 `.claude/worktrees/referral-admin`)

## 목표
친구 초대가 가입을 데려오는지(링크 연 사람 → 가입 → 별 받음 → 결제)와 한 사람이 유난히 많이 받는지를 어드민에서 본다. 설계 `docs/superpowers/specs/2026-12-19-친구-초대-어드민-design.md`.

## 지금 상태
- 계획 6작업 중 1~5 끝(단계마다 검토, 작업마다 리뷰 통과). 남은 건 Task 6(마무리)과 실물 확인.
- DB: 집계 함수 6개 PR #205(`claude/referral-admin-db`, base dev) — Codex 깨끗 · Claude 리뷰 중요 문제 없음 · **운영자 머지 대기**.
- 화면(이 브랜치): 숫자 변환 함수 `lib/admin/referral.ts` · 공유 버튼 누름 기록 `invite_share_clicked` · 새 메뉴 `/admin/referrals` · 대시보드 한 줄 · 회원 상세 두 칸. 타입·전체 테스트·빌드 통과. 브랜치 전체 검토(Critical·Important 0) 뒤 작은 점 4개 반영까지 끝.
- 이 브랜치는 `claude/referral-stars`(PR #202, 아직 dev 미머지) 위에 있다.

## 다음 할 일
1. [어디서든] 운영자가 #202 · #205 를 dev 에 머지.
2. [로컬에서] #205 머지 뒤: Supabase 적용 확인 → 함수마다 정확한 인자로 anon 키 호출 401 → 시험 데이터(작업 폴더 `.superpowers/sdd/…/`, git 무시)로 RPC 값 재확인 → 지움.
3. [로컬에서] #202 머지 뒤 `origin/dev` 합치기 → 어드민 쿠키 주입으로 `/admin/referrals?p=7|30|all` · 대시보드 줄 · 회원 상세를 시험 데이터로 확인(PC 폭 사진) → 이 파일 지우고 ROADMAP 8번 끝남 → PR(base dev) → `@codex review`.

## 확인 못 한 것
- 화면 세 곳을 실제 DB 함수에 붙여 본 적 없음(함수가 dev 에 아직 없다). 인자·칸 이름은 작업 리뷰에서 글로 대조만 했다.
- 함수의 `CREATE` 문 자체 실행·권한(anon 401)은 #205 머지 때 처음.

## 건드리면 안 되는 것
- 친구 초대 지급 규칙·키(`lib/referral/referral.ts`) — 이 일은 보기만 한다.
- 대시보드 기존 칸의 정의(매출·가입).
