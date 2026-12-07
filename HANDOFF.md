# 안드로이드 첫 출시 (+ 애플 로그인 실패 안내 문구)

- 마지막 갱신: 2026-12-07 · 자리: 로컬(운영자 PC, 워크트리 `.claude/worktrees/android-release`)

## 목표
구글 플레이에 별콩톡 안드로이드 앱(`com.byeolkongtalk.app`)을 처음 낸다. 같은 코드로 아이폰도 1.0.1 로 올린다.

## 지금 상태
- 구글 플레이 조직 계정 가입·본인 확인 끝(운영자, 12-07). 콘솔 홈의 할 일은 다 했다고 운영자가 말함.
- 코드(이 브랜치): 앱 버전 1.0.0 → 1.0.1 · 애플 로그인 창이 '알 수 없는 오류'(`ERR_REQUEST_UNKNOWN`)로 끝날 때만 실패 알림을 "애플 로그인이 잠깐 안 되고 있어 / 한 번 더 눌러 보거나 카카오로 들어와줘"로(`mobile/src/auth/loginFailure.ts` `loginFailureAlert` + 테스트). 그 밖의 실패 문구는 그대로.
- 이미 되어 있는 것(코드 확인): 안드로이드 앱에선 애플 로그인 버튼이 숨는다(`lib/auth/apple-login-flag.ts`) · 구글 결제 확인·환불 알림 서버 코드는 운영(main)에 있다(`lib/payment/iap/google.ts`, `/api/payment/iap/google/notify`) — 값만 비어 있다 · 운영 안드로이드 빌드는 FCM 파일이 없으면 멈추게 막혀 있다(`mobile/app.config.ts`).
- EAS 환경 변수(이름만 확인, 12-07): production = `KAKAO_NATIVE_APP_KEY` 하나뿐 → **`GOOGLE_SERVICES_JSON` 이 없어 운영 안드로이드 빌드가 지금은 멈춘다**. preview 에는 있다(개발용 패키지).

## 다음 할 일 (순서대로)
1. [로컬에서] 운영자 — Firebase 에 안드로이드 앱 `com.byeolkongtalk.app` 추가 → `google-services.json` 받기 → EAS production 파일 변수로 올리기:
   `npx eas-cli@latest env:create --environment production --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret` (mobile 폴더). 파일은 커밋하지 않는다.
2. [로컬에서] 운영자 — Expo 푸시가 운영 패키지로 보낼 수 있게 FCM V1 서비스 계정 키를 EAS 자격 증명에 올린다(`npx eas-cli@latest credentials -p android` → production → Google Service Account → FCM V1). 개발용 패키지에 한 것과 같은 방식.
3. [로컬에서] 첫 운영 빌드: `npx eas-cli@latest build -p android --profile production` — 처음이면 서명 키(keystore)를 EAS 가 만들게 한다(대화형이라 운영자 터미널). 결과는 AAB.
4. [로컬에서] 운영자 — 플레이 콘솔: 앱 만들기(별콩톡·한국어·앱·무료) → 내부 테스트에 AAB 를 손으로 올린다(첫 업로드는 손으로). 12명·14일 비공개 테스트를 요구하는지 이때 확인.
5. 카카오 키 해시 — 운영 카카오 앱 → Android 플랫폼: 패키지 `com.byeolkongtalk.app` + 키 해시 2개(EAS 업로드 키 SHA-1 · 플레이 콘솔 '앱 서명' 키 SHA-1). SHA-1(콜론 뺀 16진수) → 바이트 → base64. 빠뜨리면 플레이에서 받은 앱의 카카오 로그인이 안 된다.
6. 운영자 + 에이전트 — 별 상품 5개(`star_10`·`star_30`·`star_70`·`star_150`·`star_300`, `lib/app-bridge/protocol.ts`)를 iOS 와 같은 ID·가격으로 등록(AAB 를 올린 뒤에 만들 수 있다).
7. 운영자 + 에이전트 — 서버 결제 확인: Google Cloud 서비스 계정 → 플레이 콘솔 '사용자 및 권한'에 초대(주문·재무 보기) → JSON 을 Vercel Production `GOOGLE_PLAY_SERVICE_ACCOUNT`. 환불 알림: Pub/Sub 주제 + 푸시 구독(`https://byeolkongtalk.com/api/payment/iap/google/notify`, 인증 켬) → `GOOGLE_PUBSUB_PUSH_EMAIL`(푸시 인증 서비스 계정 이메일)·`GOOGLE_PUBSUB_AUDIENCE`(구독에 적은 대상 값) → 플레이 콘솔 수익 창출 설정에 주제 연결. 넣은 뒤 운영 재배포. `/api/health` 로 확인.
8. 운영자 — 스토어 정보·앱 콘텐츠 설문(콘텐츠 등급·대상 연령·데이터 보안·광고 없음·개인정보처리방침·계정 삭제 안내 주소·심사용 로그인 안내). 문구 초안은 본 폴더 `docs/app-store/`(커밋 안 함 — iOS 초안 옆).
9. [로컬에서] 내부 테스트로 운영자 폰 확인: 카카오 로그인 · 별 구매(라이선스 테스터) · 알림 · ROADMAP "다음" 2번 확인표도 이 빌드로. → 출시 심사 제출(운영자).
10. 아이폰 1.0.1: `npx eas-cli@latest build -p ios --profile production --auto-submit` → App Store Connect 에서 운영자가 심사 제출.

## 확인 못 한 것
- 조직 계정에 12명·14일 비공개 테스트 규정이 붙는지(구글 문서는 개인 계정 대상이라고만 씀).
- 가입 뒤 '기기 확인' 단계가 있는지(문서 미확인).
- 구글 15% 수수료가 저절로 적용되는지(예전엔 계정 그룹 등록이 필요했다).
- 이 PC 의 `mobile/node_modules`(본 폴더)엔 `expo-iap` 가 없어 eas 명령이 설정을 못 읽는다 — 이 워크트리는 `expo-iap` 가 깔린 다른 워크트리의 `mobile/node_modules` 를 바로가기로 쓴다. 빌드 전에 본 폴더 의존성을 맞출지 운영자와 정할 것(에이전트는 설치 명령을 돌리지 않는다).

## 건드리면 안 되는 것
- `google-services.json`·서비스 계정 JSON·키 값은 저장소·PR·대화에 쓰지 않는다.
- 운영 Vercel 환경 변수·플레이 콘솔·카카오 콘솔·Firebase 는 운영자가 직접 만진다.
- 애플 로그인 실패 문구는 이 코드 하나만 — 다른 실패 문구는 바꾸지 않는다(운영자 12-04 결정 범위).
