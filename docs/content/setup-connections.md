# 조회 연결 1회 설정 안내 (운영자용)

콘텐츠 성과를 Claude가 직접 조회하려면 매체 다섯 곳의 열쇠가 필요하다. 한 번만 하면 된다.

**열쇠 넣는 곳:** `C:\Users\c\Desktop\vibe\project\byeolkong_talk\.env.local` 맨 아래.
- 한 줄에 `이름=값` 하나씩 적는다.
- 따옴표와 앞뒤 공백은 넣지 않는다.
- 이 파일은 git에 올라가지 않는다. 열쇠 값은 채팅에 붙여 넣지 않는다.
- 자동으로 갱신되는 토큰(인스타·유튜브)은 Claude가 `C:\Users\c\.secrets\byeolkong-content-tokens.json`에 따로 저장한다. 저장소 밖이라 커밋될 일이 없다.

**끝나면:** 한 곳씩 끝날 때마다 Claude에게 "○○ 넣었어"라고 말한다. Claude가 연결을 확인한다.

권하는 순서: ① 구글(서치콘솔·유튜브를 같은 프로젝트에서) → ② 네이버 두 곳 → ③ 인스타.

---

## 1. 구글 서치콘솔 (검색어·노출·클릭)

[console.cloud.google.com](https://console.cloud.google.com)에서 한다.

1. 위쪽 프로젝트 선택 → **새 프로젝트** → 이름 `byeolkong-content` → 만들기.
2. **API 및 서비스 → 라이브러리**에서 `Google Search Console API`를 검색해 **사용**을 누른다.
3. **IAM 및 관리자 → 서비스 계정 → 서비스 계정 만들기.**
   - 이름은 `content-reader`로 한다.
   - 역할은 주지 않고 **완료**를 누른다.
4. 만든 서비스 계정에서 다음을 한다.
   - **키** 탭 → 키 추가 → 새 키 만들기 → **JSON** → 파일이 내려받아진다.
   - 그 파일을 저장소 **밖**으로 옮긴다. 예: `C:\Users\c\.secrets\gsc-sa.json`
   - 서비스 계정 이메일(`content-reader@...iam.gserviceaccount.com`)을 복사해 둔다.
5. [search.google.com/search-console](https://search.google.com/search-console)에서 다음을 한다.
   - 별콩톡 속성 → **설정 → 사용자 및 권한 → 사용자 추가**
   - 4번에서 복사한 이메일을 넣고, 권한은 **제한됨**으로 한다.
6. 왼쪽 위 속성 이름을 본다. `byeolkongtalk.com`만 보이면 도메인 속성이고, `https://...`면 URL 속성이다.

```
GSC_SERVICE_ACCOUNT_FILE=C:/Users/c/.secrets/gsc-sa.json
GSC_SITE_URL=sc-domain:byeolkongtalk.com
```

- URL 속성이면 `GSC_SITE_URL`에 `https://byeolkongtalk.com/`처럼 화면에 보이는 그대로 넣는다.
- 경로는 `/`로 적는다.

## 2. 유튜브 애널리틱스 (쇼츠 성과)

1번과 **같은 구글 클라우드 프로젝트**에서 한다. 쇼츠를 올릴 유튜브 채널이 먼저 있어야 한다.

1. **API 및 서비스 → 라이브러리**에서 `YouTube Analytics API`를 찾아 **사용**을 누른다.
2. **Google 인증 플랫폼(OAuth 동의 화면) → 시작하기.**
   - 앱 이름은 `byeolkong-content`로 하고 지원 이메일을 넣는다.
   - 대상은 **외부**로 고른다.
   - 연락처 이메일을 넣고 → 만들기.
3. **대상** 메뉴 → 게시 상태에서 **앱 게시**를 눌러 **프로덕션**으로 바꾼다.
   - 이걸 안 하면 7일마다 로그인이 풀린다.
4. **클라이언트 → 클라이언트 만들기.**
   - 유형은 **데스크톱 앱**, 이름은 `content-cli`로 한다.
   - 나온 클라이언트 ID와 비밀번호를 적는다.

```
YT_OAUTH_CLIENT_ID=...
YT_OAUTH_CLIENT_SECRET=...
```

**넣은 뒤:**
- Claude가 로그인 명령을 실행하면 브라우저가 열린다.
- **쇼츠 올리는 채널의 구글 계정**으로 로그인한다.
- "Google에서 확인하지 않은 앱" 경고가 뜨면 **고급 → 이동**을 누른 뒤 허용한다. 우리가 만든 앱이라 정상이다.

## 3. 네이버 검색광고 키워드 도구 (월 검색수)

광고를 안 돌려도 무료로 쓸 수 있다.

1. [searchad.naver.com](https://searchad.naver.com)에서 가입하고 광고 계정을 만든다. 충전은 하지 않는다.
2. 광고시스템 → 위 메뉴 **도구 → API 사용 관리** → **네이버 검색광고 API 서비스 신청.**
3. 화면의 **CUSTOMER_ID**, **액세스라이선스**, **비밀키**를 적는다.

```
NAVER_SEARCHAD_CUSTOMER_ID=...
NAVER_SEARCHAD_API_KEY=...(액세스라이선스)
NAVER_SEARCHAD_SECRET=...(비밀키)
```

## 4. 네이버 데이터랩 (검색어 추이)

데이터랩 검색어 트렌드는 이제 **네이버 클라우드의 NAVER API HUB**에서 받는다. developers.naver.com 에서 만든 키로는 인증이 안 된다(12-05 실호출로 확인).

1. [console.ncloud.com](https://console.ncloud.com)에 로그인한다.
2. 왼쪽 위 **Menu → Services → Application Services → NAVER API HUB**로 간다.
3. 왼쪽 **Application → [Application 등록]**을 누른다.
   - 쓸 API 에서 **검색어 트렌드(Search Trend)**를 고르고 [다음]을 누른다.
   - 이름은 `byeolkong-content`로 하고 [완료]를 누른다.
4. 만든 Application 을 고르고 **API 관리 → [인증 정보]**에서 Client ID 와 Client Secret 을 복사한다.

```
NAVER_DATALAB_CLIENT_ID=...(Client ID)
NAVER_DATALAB_CLIENT_SECRET=...(Client Secret)
```

## 5. 인스타그램 (릴스 성과)

광고에 쓰는 그 인스타 계정이고, 프로페셔널(비즈니스/크리에이터) 계정이어야 한다. 광고용 기존 앱과 섞지 않게 **새 앱**을 만든다.

1. [developers.facebook.com](https://developers.facebook.com) → **내 앱 → 앱 만들기.**
   - 이름: `byeolkong-content`
   - 사용 사례: **Instagram에서 메시지 및 콘텐츠 관리**
   - 비즈니스 포트폴리오: 연결하지 않아도 된다.
2. 앱 대시보드에서 **Instagram API → Instagram 로그인을 통한 API 설정**으로 간다.
3. **1. 액세스 토큰 생성**에서 **계정 추가**를 누르고 별콩톡 인스타로 로그인한다.
   - 권한 화면에서는 모두 허용한다.
   - 쓰는 권한은 `instagram_business_basic`과 `instagram_business_manage_insights`다.
4. 계정 옆 **토큰 생성**을 누르고 나온 토큰을 복사한다(60일짜리, 이후 Claude가 자동 갱신). 같은 줄에 보이는 숫자 **Instagram 사용자 ID**도 적는다.
   - 계정 추가가 막히면: **앱 역할 → 역할 → Instagram 테스터**에 인스타 계정을 추가한다.
   - 그다음 인스타 앱 **설정 → 웹사이트 권한(앱 및 웹사이트) → 테스터 초대**에서 수락하고 3번부터 다시 한다.

```
IG_ACCESS_TOKEN=...
IG_USER_ID=...
```

---

## 대상 아님

- **네이버 서치어드바이저:** 조회 API가 없다. 필요할 때 운영자가 화면 캡처를 준다.
- **틱톡:** 이번 범위에서 뺐다.
