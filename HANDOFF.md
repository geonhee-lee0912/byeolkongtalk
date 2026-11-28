# 종료된 우리 사이·연애 시뮬 페르소나와 죽은 코드 지우기

- 마지막 갱신: 2026-11-29 · 자리: 로컬(Claude, 워크트리 remove-closed-personas)

## 목표
이미 410 으로 닫힌 우리 사이(연애 상담·판정·인-스레드 드로우)·연애 시뮬의 별콩이 페르소나 파일 5개(`data/persona/byeolkong_relationship.md`·`byeolkong_relationship_draw.md`·`byeolkong_verdict_inthread.md`·`byeolkong_sim.md`·`doll_partner.md`)와 그걸 읽는 도달 불가 코드를 지운다. 410 응답은 그대로 둔다.

## 지금 상태
- 브랜치를 막 땄다(origin/dev 에서). 코드 변경 없음.

## 다음 할 일
1. [어디서든] 페르소나 5개 삭제 + `lib/claude.ts` 의 우리 사이·시뮬 빌더 + 410 뒤 도달 불가 코드·전용 테스트·QA 케이스 정리
2. [어디서든] tsc · 전체 테스트 · next build
3. [어디서든] HANDOFF 지우고 ROADMAP "끝남" → PR(base dev) → `@codex review`

## 확인 못 한 것
- 없음(시작 전)

## 건드리면 안 되는 것
- `byeolkong_core.md`·`byeolkong_tarot.md`·`byeolkong_saju.md`·`byeolkong_fortune.md`, `lib/claude.ts` 의 타로·코어 부분(다른 세션이 재작성 중)
- 지난 대화 보기(어드민·마이페이지 읽기 경로), DB·마이그레이션·별·결제·로그인
