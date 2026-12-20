// 개인정보처리방침 본문 — /privacy 페이지와 동의 화면의 문서 시트(components/consent/DocSheet)가 같이 쓴다.
// 운영자 검토 반영(12-11, 설계 2026-12-10 §5). 시행일은 배포 날 SHIM_DATE 와 lib/legal/archive.ts 의 판 날짜를 같이 바꾼다(CONSENT_REVISION_DATE 는 고정 — 동의 화면 판 날짜).

const SHIM_DATE = "2026년 12월 20일";
const CONSENT_REVISION_DATE = "2026년 12월 14일"; // 동의 화면이 시작된 판 — 아래 미동의 정리 기준일·지난 개정 이력은 이 날짜에 묶인다

// 제6조의2 국외 이전 — 개인정보 보호법 제28조의8 제2항 항목
// (받는 자와 연락처·국가·항목·시기와 방법·목적·보관 기간·거부 방법과 효과).
// AI 업체·모델이나 호스팅을 바꾸면 이 목록과 제6조 위탁 표, 민감정보 동의서(SensitiveConsentBody)를 같이 고칠 것.
const REFUSE_CORE =
  "개인정보 보호책임자(제10조)에게 거부를 요청하거나 회원 탈퇴로 전송을 끝낼 수 있습니다.";
const REFUSE_PUSH =
  "앱에 로그인하기 전에 기기에서 알림을 꺼 두거나 알림 허용 요청을 거절하면 거부할 수 있고, 거부해도 알림 외의 서비스는 이용할 수 있습니다. 이미 등록한 기기는 앱에서 로그아웃한 뒤 앱을 삭제해야 전송이 멈춥니다.";

const OVERSEAS_TRANSFERS = [
  {
    to: "OpenAI",
    contact: "dsar@openai.com",
    country: "미국",
    items:
      "고민·대화 내용과 앞선 AI 답변, 감정 태그, 뽑은 카드, 사주 간지·성별·나이, 궁합·연애 상담·별마루에 쓰려고 고르거나 입력한 이름 또는 호칭",
    when: "상담·풀이를 요청할 때마다 회사 서버에서 API 호출로 암호화된 네트워크를 통해 실시간 전송",
    purpose: "AI 상담 답변과 사주·타로·운세 풀이 생성",
    period: "업체가 남용 감시를 위해 최대 30일 보관한 뒤 삭제. 모델 학습에 쓰지 않음(데이터 공유 설정 꺼짐)",
    refuse: `${REFUSE_CORE} 거부하면 AI 상담·풀이를 이용할 수 없습니다.`,
  },
  {
    to: "Anthropic, PBC",
    contact: "privacy@anthropic.com",
    country: "미국",
    items:
      "① 위기 표현이 의심되는 회원의 마지막 메시지(최대 1,500자) ② AI 답 가운데 다른 언어로 깨져 나온 낱말과 그 앞뒤 몇 글자",
    when: "① 사주·타로 상담에서 위기 표현이 애매하게 감지될 때 ② AI 답에 깨진 낱말이 나올 때, 회사 서버에서 API 호출로 암호화된 네트워크를 통해 실시간 전송",
    purpose: "① 상담 안전 확인(위기 표현 판정) ② AI 답의 글자 오류 고치기",
    period:
      "업체가 30일 안에 삭제. 업체 이용정책 위반으로 분류되면 입력·출력은 최대 2년, 분류 점수는 최대 7년 보관. 모델 학습에 쓰지 않음(데이터 공유 설정 꺼짐)",
    refuse: `${REFUSE_CORE} 위기 표현 판정 없이는 상담을 안전하게 제공할 수 없어, 거부하면 상담을 이용할 수 없습니다.`,
  },
  {
    to: "Vercel Inc.",
    contact: "privacy@vercel.com",
    country: "미국 등",
    items: "서비스 이용 중 주고받는 정보 (요청 내용, 접속 기록)",
    when: "서비스를 이용할 때마다 암호화된 네트워크로 전송",
    purpose: "웹 서비스 호스팅",
    period: "위탁 계약 종료 시까지 (로그는 업체 정책에 따름)",
    refuse: `${REFUSE_CORE} 서비스 운영에 꼭 필요하므로 거부하면 서비스를 이용할 수 없습니다.`,
  },
  {
    to: "Apple Inc. (로그인)",
    contact: "https://www.apple.com/kr/legal/privacy/contact/",
    country: "미국 등",
    items: "Apple 로그인 인증값, 연결 해제용 인증 토큰, 앱 구분값",
    when: "Apple로 로그인할 때와 탈퇴할 때 회사 서버에서 암호화된 네트워크로 전송",
    purpose: "Apple 로그인 인증 및 연결 해제",
    period: "업체 정책에 따름",
    refuse:
      "Apple로 로그인하지 않으면 거부할 수 있습니다. 이미 Apple로 가입한 회원이 거부하면 그 계정으로 로그인할 수 없습니다.",
  },
  {
    to: "Apple Inc. (앱 결제)",
    contact: "https://www.apple.com/kr/legal/privacy/contact/",
    country: "미국 등",
    items: "앱 결제 거래 번호, 상품 번호, 회원 계정 연결값(회원 번호를 되돌릴 수 없게 바꾼 값)",
    when: "아이폰 앱에서 결제할 때 기기에서, 결제 확인 때 회사 서버에서 암호화된 네트워크로 전송",
    purpose: "앱 결제 확인과 환불 처리",
    period: "업체 정책에 따름",
    refuse: "아이폰 앱에서 결제하지 않으면 전송되지 않습니다. 거부해도 결제 외의 서비스는 이용할 수 있습니다.",
  },
  {
    to: "Google LLC (앱 결제)",
    contact: "https://support.google.com/policies/contact/general_privacy_form",
    country: "미국 등 Google 또는 그 수탁자의 시설이 있는 국가",
    items: "구매 토큰, 상품 번호, 회원 계정 연결값(회원 번호를 되돌릴 수 없게 바꾼 값)",
    when: "안드로이드 앱에서 결제할 때 기기에서, 결제 확인과 처리 때 회사 서버에서 암호화된 네트워크로 전송",
    purpose: "앱 결제 확인과 환불 처리",
    period: "업체 정책에 따름",
    refuse: "안드로이드 앱에서 결제하지 않으면 전송되지 않습니다. 거부해도 결제 외의 서비스는 이용할 수 있습니다.",
  },
  {
    to: "650 Industries, Inc. (Expo)",
    contact: "https://expo.dev/contact",
    country: "미국 등",
    items: "푸시 토큰, 앱 설치 식별자, 앱·프로젝트 식별 정보, 기기 운영체제 구분, 접속 IP, 알림 제목·내용과 종류, 알림으로 열 화면 주소(상담 식별자가 포함될 수 있음), 발송 번호, 수신거부 처리용 값",
    when: "앱에 로그인했고 기기에서 알림이 허용된 때 토큰 발급을 위해 기기에서(한번 등록한 기기는 로그아웃 뒤에도 앱 실행 시 갱신될 수 있음), 알림 발송과 결과 확인 시 회사 서버에서 암호화된 네트워크로 전송",
    purpose: "앱 푸시 알림 발송",
    period: "알림 내용은 전달 중 메모리·대기열에만 보관. 토큰 등은 업체 정책상 필요한 기간",
    refuse: REFUSE_PUSH,
  },
  {
    to: "Google LLC (알림)",
    contact: "https://support.google.com/policies/contact/general_privacy_form",
    country: "미국 등 Google 또는 그 수탁자의 시설이 있는 국가",
    items: "Firebase 설치 식별자, 기기 푸시 토큰, 앱 정보, 접속 IP, 알림 제목·내용과 첨부 정보",
    when: "안드로이드 앱에 로그인했고 기기에서 알림이 허용된 때 토큰 발급을 위해 기기에서(한번 등록한 기기는 로그아웃 뒤에도 앱 실행 시 갱신될 수 있음), 알림 발송 시 Expo를 거쳐 암호화된 네트워크로 전송",
    purpose: "안드로이드 푸시 알림 전달",
    period: "설치 식별자는 회사가 Google에 삭제를 요청할 때까지 보관하고 요청 후 180일 안에 삭제. 그 밖은 업체 정책에 따름",
    refuse: REFUSE_PUSH,
  },
  {
    to: "Apple Inc. (알림)",
    contact: "https://www.apple.com/kr/legal/privacy/contact/",
    country: "미국 등",
    items: "기기 푸시 토큰, 앱 정보, 접속 IP, 알림 제목·내용과 첨부 정보",
    when: "아이폰 앱에 로그인했고 기기에서 알림이 허용된 때 토큰 발급을 위해 기기에서(한번 등록한 기기는 로그아웃 뒤에도 앱 실행 시 갱신될 수 있음), 알림 발송 시 Expo를 거쳐 암호화된 네트워크로 전송",
    purpose: "아이폰 푸시 알림 전달",
    period: "전달하지 못한 알림은 30일 이하. 그 밖은 업체 정책에 따름",
    refuse: REFUSE_PUSH,
  },
];

export default function PrivacyBody() {
  return (
    <>
      <p className="text-11 text-text-light text-center mb-6">
        시행일: {SHIM_DATE}
      </p>

      <div className="text-13 text-eye-purple leading-relaxed space-y-6">
        <p className="text-13 text-text-light leading-[1.7]">
          브레이브샤인(이하 &ldquo;회사&rdquo;, 서비스명: 별콩톡)는 「개인정보 보호법」 및 「정보통신망
          이용촉진 및 정보보호 등에 관한 법률」에 따라 회원의 개인정보를
          소중히 여기며, 다음과 같이 개인정보처리방침을 수립하여 공개합니다.
          이 방침은 동의를 받는 문서가 아니라 회사가 개인정보를 어떻게 처리하는지
          알려 드리는 문서입니다. 동의가 필요한 처리는 제3조의 &lsquo;2. 동의를 받아 처리하는 개인정보&rsquo;에 따로 적었습니다.
        </p>

        <Article title="제1조 (수집하는 개인정보 항목)">
          회사는 다음 정보를 수집합니다.
          <ol className="list-decimal pl-5 space-y-1 mt-2">
            <li><b>카카오로 가입·로그인 시</b>: 카카오 계정 식별자, 닉네임, 프로필
              이미지 URL</li>
            <li><b>Apple로 가입·로그인 시</b>: Apple 계정 식별자, 이름(가입 시
              Apple이 제공한 경우에 한하며 닉네임으로 저장), 연결 해제용 인증
              토큰과 그 토큰을 발급한 앱 구분값. 이메일은 요청하거나 저장하지
              않습니다.</li>
            <li><b>앱 로그인 시</b>: 로그인 유지용 토큰과 로그인 전달용 1회용
              코드의 해시, 각각의 발급·만료·사용·폐기 일시, 기기 운영체제
              구분</li>
            <li><b>약관 동의 시</b>: 동의·거부한 항목(만 14세 이상 확인, 이용약관,
              민감정보 처리), 문서 버전, 일시, 동의한 화면, 이용 환경(웹·아이폰
              앱·안드로이드 앱)</li>
            <li><b>서비스 이용 시</b>: 입력한 고민 텍스트, 선택한 감정 태그,
              생년월일·태어난 시·성별(사주풀이), 뽑은 카드(타로), AI 대화 내용과
              AI가 만든 답변. 고민과 대화에 회원이 적은 마음 상태·건강·성생활 등에
              관한 정보는 민감정보로 따로 다룹니다(제3조의2).</li>
            <li><b>궁합·연애 상담 이용 시</b>: 회원이 입력한 본인과
              상대방(지인 포함)의 이름 또는 호칭, 생년월일, 태어난 시, 성별,
              관계 분류</li>
            <li><b>비회원(게스트) 무료 서비스 이용 시</b>: 표시 이름,
              생년월일, 태어난 시(입력한 경우), 지정한 관계 분류(예: 인연 별자리 참여).
              만 14세 미만의 생년월일은 받지 않습니다.</li>
            <li><b>웹 결제 시</b>: 결제 수단(카드사명·일부 마스킹된 번호 등), 결제 일시, 결제 금액,
              결제대행사(PG사) 거래 ID. 결제를 준비하고 결제창을 열기 위해 회원
              식별자와 닉네임(Apple 회원은 이름일 수 있음)을 결제대행사에 전달합니다.</li>
            <li><b>앱 결제(Apple App Store·Google Play) 시</b>: 스토어 거래 번호 또는
              구매 토큰, 상품, 결제 일시, 금액, 환불 여부와 일시. 카드 번호 등 결제
              수단 정보는 스토어가 처리하며 회사는 받지 않습니다.</li>
            <li><b>자동 수집</b>: 접속 IP, 쿠키(세션/익명 식별, 광고 성과
              측정), 기기·브라우저 정보, 접속 일시, 유입 경로(광고 클릭
              식별자, UTM 등)</li>
            <li><b>앱 이용 시</b>:{" "}
              로그인 회원이 앱을 마지막으로 연 일시</li>
            <li><b>앱 알림 이용 시</b>:{" "}
              푸시 토큰, 기기 운영체제 구분, 앱 버전, 기기 등록·최근 확인·중지 일시, 알림 종류별
              설정, 알림 요청에 대한 응답과 일시, 다시 볼 날 예약(상담 식별자, 날짜, 처리 상태),
              알림 발송 기록(종류, 광고 여부, 대상 식별값, 발송 일시, 기기 수와 운영체제 구분,
              접수번호와 푸시 토큰, 처리 결과 확인·열람·수신거부 일시)</li>
            <li><b>친구 초대 이용 시</b>:{" "}
              초대 코드, 초대한 회원과 초대로 가입한 회원의 관계, 가입·별 지급 일시</li>
            <li><b>광고성 정보 수신 동의 시</b>:{" "}
              동의·철회 상태, 최초·최근 동의 일시, 철회 일시, 동의·철회한 화면 또는 경로, 처리 결과
              통지와 정기 확인 통지 기록</li>
          </ol>
          <p className="mt-2 text-text-light">
            ※ 다른 사람의 정보를 입력할 때는 그 사람에게 먼저 알려 주세요.
          </p>
        </Article>

        <Article title="제2조 (개인정보 수집 방법)">
          <ol className="list-decimal pl-5 space-y-1">
            <li>카카오 또는 Apple 소셜 로그인 절차. Apple 로그인 시 Apple이
              발급한 인증값으로 본인을 확인하며, 연결 해제용 토큰의 발급과 탈퇴
              시 연결 해제를 위해 인증값을 Apple 서버와 주고받습니다.</li>
            <li>회원 또는 비회원(게스트)이 직접 입력 (고민 텍스트, 생년월일시,
              무료 서비스 참여 정보, 채팅 메시지, 동의 화면의 선택 등)</li>
            <li>결제 진행 시 결제대행사(PG사) 연동, 앱 결제 시 Apple·Google 스토어
              연동(결제 확인과 환불 알림)</li>
            <li>
              쿠키, 로그, 앱에 포함된 푸시 알림 도구(Expo, Firebase Cloud
              Messaging, Apple Push Notification service) 등을 통한 자동
              수집
            </li>
          </ol>
        </Article>

        <Article title="제3조 (개인정보의 처리 목적과 근거)">
          <p>
            회사는 개인정보를 처리 근거에 따라 다음 두 가지로 나누어 처리합니다.
          </p>

          <p className="mt-3 font-bold">1. 동의 없이 처리하는 개인정보</p>
          <ul className="list-disc pl-5 mt-1 space-y-1">
            <li>
              이용계약의 이행(「개인정보 보호법」 제15조 제1항 제4호): 회원 식별과 로그인(계정
              식별자, 닉네임, 프로필, 로그인 토큰), AI 사주·타로 해석과 상담 제공 및 대화 맥락
              유지(고민·대화 내용, 감정 태그, 생년월일·태어난 시·성별, 뽑은 카드, 상대방 정보),
              결제·환불 처리와 별 잔액 관리(웹·앱 결제 정보), 고객 문의 응대와 분쟁 해결, 회원이
              예약한 알림과 구독 알림의 발송(기기 등록 정보, 알림 설정과 응답, 다시 볼 날 예약,
              생년월일·태어난 시·성별, 구독 상태, 앱을 마지막으로 연 일시, 발송 기록). 아침 알림
              문구는 생년월일·태어난 시·성별로 계산합니다.
            </li>
            <li>
              만 14세 미만 아동의 가입 방지(같은 법 제22조의2): 만 14세 이상 확인 여부, 회원이
              본인 정보로 입력한 생년월일
            </li>
            <li>
              법령상 의무의 준수(같은 항 제2호): 결제·환불 기록 보존(전자상거래법), 접속 기록
              보존(통신비밀보호법), 광고성 정보 수신 동의·철회 상태와 일시, 처리 결과 통지와 정기
              확인 통지 기록(정보통신망법 제50조)
            </li>
            <li>
              회사의 정당한 이익(같은 항 제6호): 부정 이용 방지와 재가입 혜택 중복 수령
              방지(로그인 수단 해시, 혜택 수령 기록), 동의 내역 증빙(동의 기록), 알림 중복·과다
              발송 방지와 오류 확인·통계(발송·열람·수신거부 기록, 앱을 마지막으로 연 일시,
              동의·철회 이력과 경로), 위기 상황의 광고 제외(최근 30일 안의 위기 감지 기록 유무),
              서비스 개선을 위한 통계(회원을 알아볼 수 없게 처리한 이용 기록)
            </li>
            <li>친구 초대 별 지급(이용계약의 이행): 초대 링크로 가입한 회원과 초대한 회원에게
              별을 지급하기 위한 초대 코드·초대 관계·지급 기록</li>
            <li>
              광고 성과 측정(웹에서만): 제8조의2에서 정한 정보와 방법으로 처리하며, 같은 조의
              방법으로 거부할 수 있습니다.
            </li>
          </ul>

          <p className="mt-3 font-bold">2. 동의를 받아 처리하는 개인정보</p>
          <ul className="list-disc pl-5 mt-1 space-y-1">
            <li>
              민감정보 — 필수, 다른 동의와 따로 받음(같은 법 제23조 제1항 제1호): 상담 중 회원이
              적은 마음 상태·정신건강을 포함한 건강, 성생활 등에 관한 정보와 위기 기록. 처리
              목적·보관 기간과 동의하지 않을 때의 처리는 제3조의2에서 안내합니다.
            </li>
            <li>
              광고성 앱 알림 — 선택(같은 법 제15조 제1항 제1호): 광고성 정보 수신에 동의한 회원에게
              광고성 앱 알림(오늘의 흐름 맛보기, 하던 이야기 이어가기, 재방문 안내)을 보내기 위해
              푸시 토큰, 생년월일·태어난 시·성별, 구독 상태, 앱을 마지막으로 연 일시, 최근 상담의
              대화 시각과 종료 여부를 이용합니다. 동의하지 않아도 서비스를 이용할 수 있습니다.
            </li>
          </ul>

          <p className="mt-3 font-bold">3. 운영자의 상담 대화 열람</p>
          <p className="mt-1">
            회사가 지정한 관리자는 관리자 화면에서 회원의 상담 대화 원문을 열람할 수 있습니다.
            열람은 오류 확인, 문의·환불 처리, 서비스 품질 개선, 위기 기록의 안전 검토를 위해
            필요한 범위에서 최소한으로 하며, 열람한 대화를 광고·마케팅에 쓰지 않습니다. 상담
            대화에 담긴 민감정보의 열람은 회원이 동의한 민감정보 처리 동의서의 목적 안에서만
            합니다.
          </p>
        </Article>

        <Article title="제3조의2 (민감정보의 처리)">
          <ol className="list-decimal pl-5 space-y-1">
            <li>처리 항목: 상담 중 회원이 적은 고민과 대화 내용에 담긴 마음
              상태·정신건강을 포함한 건강, 성생활 등에 관한 정보(지금까지 저장된
              상담 대화를 포함합니다), 위기 기록(위기 표현 감지 결과와 해당 대화의
              발췌, 제5조의2).</li>
            <li>처리 목적: AI 상담 답변과 운세 풀이의 생성, 위기 표현의 감지와
              전문기관 연락처 안내·안전성 검토, 오류 확인·문의·환불 처리·서비스
              품질 개선을 위한 운영자 열람(제3조의 &lsquo;3. 운영자의 상담 대화 열람&rsquo;).</li>
            <li>보관 기간: 상담 대화는 회원 탈퇴 시까지, 위기 기록은 감지일부터
              1년(그 전에 탈퇴하거나 동의하지 않아 상담 대화가 삭제되면 함께 삭제).</li>
            <li>처리 근거: 이용약관과 따로 받는 민감정보 처리 동의(「개인정보
              보호법」 제23조 제1항 제1호). 상담은 회원이 적은 내용을 처리해야만
              제공할 수 있어 필수 동의로 받으며, 동의하지 않으면 상담 등 서비스를
              이용할 수 없습니다.</li>
            <li>동의하지 않을 때의 처리: 동의 화면에서 &lsquo;동의하지 않기&rsquo;를
              확정하면 저장된 상담 대화를 바로 삭제합니다(계정·별·결제 기록은
              남습니다). {CONSENT_REVISION_DATE} 이후 가입한 회원이 가입일부터 7일 안에 동의하지
              않고 결제한 적도 없으면 계정을 삭제하며, 기존 회원이 {CONSENT_REVISION_DATE}부터
              3개월 안에 동의하지 않으면 저장된 상담 대화를 삭제합니다.</li>
            <li>AI 업체로의 전송: AI 답변 생성과 위기 표현 판정을 위해 상담 내용을
              OpenAI·Anthropic(미국)에 보냅니다(제6조의2).</li>
          </ol>
        </Article>

        <Article title="제4조 (개인정보의 보유 및 이용 기간)">
          회원의 개인정보는 회원 탈퇴 시까지 보유하며, 탈퇴 시 즉시 파기합니다.
          단, 관계 법령에 따라 다음 정보는 정해진 기간 동안 보관합니다.
          <ul className="list-disc pl-5 mt-2 space-y-1">
            <li>결제·환불 기록(결제 일시·금액·상품, 환불 여부, 결제대행사 거래 ID 또는
              스토어 거래 번호): 5년 (전자상거래법). 탈퇴 시 회원 계정과의 연결을 끊고
              보관합니다.</li>
            <li>이메일로 접수된 소비자 불만·분쟁 처리 기록: 3년 (전자상거래법)</li>
            <li>서비스 접속 로그: 3개월 (통신비밀보호법)</li>
          </ul>
          <p className="mt-3">
            초대 기록(초대 코드, 초대한 회원과 가입한 회원의 관계, 가입·별 지급 일시)은 회원이 탈퇴하면 그
            회원의 식별자를 지우고 초대 코드와 일시만 남깁니다.
          </p>
          <p className="mt-3">
            별 충전·사용 내역, 별마루 구독 내역, 서비스 안에서 남긴 1:1 문의, 약관 동의
            기록은 탈퇴 시 삭제합니다. 상담 대화는 탈퇴 시 삭제하며, 민감정보 처리에
            동의하지 않은 경우에는 제3조의2 제5호에 따라 그 전에 삭제합니다.
          </p>
          <p className="mt-3">
            위기 기록(감지 결과와 발췌)은 감지일부터 1년간 보관한 뒤 파기합니다. 그 전에
            회원이 탈퇴하거나, 민감정보 처리에 동의하지 않아 상담 대화가 삭제되면
            위기 기록도 함께 바로 삭제합니다.
          </p>
          <p className="mt-3">
            앱 알림 정보는 다음과 같이 보관합니다. 기기 등록 정보는 앱에서 로그아웃할 때 삭제를 요청해
            지우며, 삭제되지 않았거나 사용이 중지된 기록은 탈퇴 시 파기합니다. 다시 볼 날 예약은 해당
            상담이 삭제되거나 탈퇴하면 파기합니다. 알림 설정·응답, 발송 기록, 앱을 마지막으로 연
            일시, 광고성 정보 수신 동의·철회·통지 기록은 탈퇴 시까지 보관하며, 동의를 철회해도 그
            기록은 탈퇴 시까지 남습니다. 발송 기록에 담긴 푸시 토큰과 접수번호는 발송 처리 결과를
            확인하거나 확인 기한(발송 후 24시간)이 지나면 이후 확인 작업 때 삭제하고, 그 자리에는
            기기 운영체제 구분만 남깁니다.
          </p>
          <p className="mt-3">
            Apple 연결 해제용 인증 토큰은 암호화하여 보관하며, 다시 로그인해 새
            토큰으로 교체되거나 회원이 탈퇴할 때까지 보관합니다. 앱 로그인
            유지용 토큰은 발급 후 90일간 유효하고, 사용할 때마다 새 토큰으로
            교체되어 그때부터 다시 90일간 유효합니다. 교체·로그아웃·만료된
            토큰과 로그인 전달용 코드의 해시 및 일시 기록은 탈퇴 시 삭제합니다.
          </p>
          <p className="mt-3">
            또한 부정 이용 방지(재가입 혜택 중복 수령 방지)와 서비스 통계를
            위해, 탈퇴 시 로그인 수단 식별자를 되돌릴 수 없게 바꾼 값(해시)과
            가입 경로 정보(UTM 등)를 탈퇴 후 3년간 보관한 뒤 파기합니다. 혜택
            수령 기록(같은 해시와 받은 혜택의 종류·일시)은 받은 날과 탈퇴한 날 중
            늦은 날부터 3년이 지나면 파기합니다.
          </p>
          <p className="mt-3">
            방문·이용 기록(방문한 페이지 경로, 유입 경로, 화면 이용 기록)은
            수집일부터 1년이 지나면 회원·익명 식별자와 유입 주소를 지워 통계로만
            남기고, 설문 응답과 오류 기록은 수집일부터 1년간 보관한 뒤
            파기합니다. 탈퇴하면 이 기록들과 회원 계정의 연결은 끊기지만, 익명
            식별자는 위 기간까지 남습니다.
          </p>
          <p className="mt-3 text-text-light">
            인연 별자리에 입력된 정보(표시 이름·생년월일·태어난 시·관계 분류,
            회원이 만든 별자리 포함)는 별자리 소유자가 다른 사람의 별을 지우거나, 입력한
            이용자가 이메일로 삭제를 요청하면 즉시 파기합니다. 그렇지 않더라도 별자리에
            마지막으로 별이 더해지거나 별자리가 회원 계정에 연결된 날부터 1년이 지나면
            그 별자리와 별자리에 입력된 정보 전체를 매일 실행되는 파기 작업 때 파기합니다.
          </p>
          <p className="mt-3">
            파기 절차와 방법: 회원이 탈퇴하면 계정과 그에 연결된 정보를 데이터베이스에서 지체 없이 영구
            삭제합니다. 다만 탈퇴 뒤에도 남는 결제·설문·접속 및 이용·오류·AI 사용량
            기록은 회원 계정과의 연결을 끊고, 별 조정·무료 이용권 지급·개인 안내 발송의 관리자 기록에
            남은 회원 식별자와 사유·안내 제목은 매일 실행되는 파기 작업 때 지웁니다. 제7조에 따라
            삭제를 요청받은 정보는 확인 후 같은 방법으로 삭제하고, 보유 기간이 끝난 정보는 이 조에서
            정한 바에 따라 삭제하거나 식별자를 지웁니다. 데이터베이스 백업에 남은 사본은 백업 보관
            기간이 지나면 삭제됩니다.
          </p>
        </Article>

        <Article title="제5조 (제3자 제공)">
          회사는 회원의 개인정보를 제3조의 처리 목적 범위 내에서만 처리하며,
          원칙적으로 제3자에게 제공하지 않습니다. 다만 다음의 경우 예외로
          합니다.
          <ol className="list-decimal pl-5 space-y-1 mt-2">
            <li>회원이 사전에 동의한 경우</li>
            <li>법령의 규정에 따라 적법한 절차로 요구받은 경우</li>
            <li>회원 본인 또는 제3자의 생명·신체에 대한 급박한 위험을 방지하기
              위해 필요한 경우 (제5조의2 참조)</li>
          </ol>
        </Article>

        <Article title="제5조의2 (위기 시그널 감지 시 처리)">
          <p>
            본 서비스는 엔터테인먼트·자기성찰 도구이며 정신건강 상담을 대체하지
            않습니다. 다만 회원의 안전을 위해, 회원이 동의한 민감정보 처리
            동의서에 따라 다음과 같이 위기 시그널을 감지하고 기록할 수 있습니다.
          </p>

          <div className="mt-3">
            <p className="font-bold text-13 mb-1.5">1. 감지 항목</p>
            <ul className="list-disc pl-5 space-y-0.5 text-text-light">
              <li>자살·자해</li>
              <li>학교폭력·따돌림</li>
              <li>가정폭력·아동학대</li>
              <li>성폭력·성희롱</li>
              <li>약물·알코올 의존</li>
            </ul>
          </div>

          <div className="mt-3">
            <p className="font-bold text-13 mb-1.5">2. 감지 방식</p>
            <p className="text-text-light">
              회원이 입력한 메시지 중 위 항목에 해당할 가능성이 있는 표현을
              자동으로 분류합니다. 표현이 애매하면 그 메시지를 Anthropic(미국)의
              AI로 한 번 더 판정합니다(제6조의2). 일상적 대화에 대한 모니터링은
              수행하지 않으며, 분류 결과는 기계적·자동적으로만 처리됩니다.
            </p>
          </div>

          <div className="mt-3">
            <p className="font-bold text-13 mb-1.5">
              3. 기록되는 정보
            </p>
            <ul className="list-disc pl-5 space-y-0.5 text-text-light">
              <li>해당 메시지의 일부 발췌 (최대 500자)</li>
              <li>매칭된 키워드</li>
              <li>위기 카테고리 및 심각도</li>
              <li>회원 식별자 (UUID 또는 익명 식별자)</li>
              <li>감지 일시</li>
            </ul>
            <p className="text-text-light mt-1.5">
              ※ 회원의 실명·전화번호·주소 등 직접 식별 정보는 기록되지
              않습니다.
            </p>
          </div>

          <div className="mt-3">
            <p className="font-bold text-13 mb-1.5">4. 이용 목적</p>
            <ul className="list-disc pl-5 space-y-0.5 text-text-light">
              <li>회원에게 즉시 전문기관 연락처 안내 (자살예방상담전화 109 등)</li>
              <li>운영자의 안전성 검토 및 후속 조치</li>
              <li>서비스의 위기 대응 품질 개선</li>
              <li>
                최근 30일 안에 감지 기록이 있는 회원을 광고성 앱 알림 발송 대상에서 제외
              </li>
            </ul>
          </div>

          <div className="mt-3">
            <p className="font-bold text-13 mb-1.5">
              5. 외부 기관 연계
            </p>
            <p className="text-text-light">
              심각도가 매우 높다고 판단되는 경우(예: 즉시적인 자해·타해 위험,
              현재 진행 중인 폭력 피해 등), 회사는 회원 본인 또는 제3자의
              생명·신체에 대한 급박한 위험을 방지하기 위해 「개인정보 보호법」
              제18조 제2항이 허용하는 범위 내에서 다음 기관에 정보를 제공할
              수 있습니다.
            </p>
            <ul className="list-disc pl-5 space-y-0.5 text-text-light mt-1.5">
              <li>수사기관 (생명·신체에 대한 급박한 위험 시)</li>
              <li>전문 상담기관 (해바라기센터, 청소년상담복지센터 등)</li>
              <li>아동·여성 보호기관</li>
            </ul>
            <p className="text-text-light mt-1.5">
              ※ 외부 기관 연계는 일상적 대화에 적용되지 않으며, 운영자의
              검토를 거쳐 회원 보호를 위한 최소한의 범위로 제한됩니다.
            </p>
          </div>

          <div className="mt-3">
            <p className="font-bold text-13 mb-1.5">6. 보유 기간</p>
            <p className="text-text-light">
              위기 기록은 감지일부터 1년간 보관한 뒤 자동 파기합니다. 그 전에
              회원이 탈퇴하거나, 민감정보 처리에 동의하지 않아 상담 대화가 삭제되면
              위기 기록도 함께 바로 삭제합니다.
            </p>
          </div>
        </Article>

        <Article title="제6조 (처리 위탁)">
          회사는 원활한 서비스 제공을 위해 다음과 같이 개인정보 처리 업무를
          위탁하고 있습니다.
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-12 border-collapse">
              <thead>
                <tr className="bg-cream/60 text-left">
                  <th className="px-2 py-1.5 border border-lilac-soft/60 font-bold">수탁사</th>
                  <th className="px-2 py-1.5 border border-lilac-soft/60 font-bold">위탁 업무</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">Supabase Inc.</td>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">데이터베이스 호스팅 및 관리 (보관 위치: 대한민국 서울)</td>
                </tr>
                <tr>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">Vercel Inc.</td>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">웹 서비스 호스팅</td>
                </tr>
                <tr>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">OpenAI</td>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">AI 상담 답변과 사주·타로·운세 풀이 생성</td>
                </tr>
                <tr>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">Anthropic, PBC</td>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">상담 안전 확인(위기 표현 2차 판정), AI 답의 글자 오류 고치기</td>
                </tr>
                <tr>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">토스페이먼츠㈜</td>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">웹 결제 처리 및 결제 정보 보관</td>
                </tr>
                <tr>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">Apple Inc.</td>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">아이폰 앱 결제 확인과 환불 처리 (App Store)</td>
                </tr>
                <tr>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">Google LLC</td>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">안드로이드 앱 결제 확인과 환불 처리 (Google Play)</td>
                </tr>
                <tr>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">㈜카카오</td>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">소셜 로그인 인증 및 프로필 정보 제공</td>
                </tr>
                <tr>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">Apple Inc.</td>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">소셜 로그인 인증 및 연결 해제</td>
                </tr>
                <tr>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">650 Industries, Inc. (Expo)</td>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">앱 푸시 알림 발송</td>
                </tr>
                <tr>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">Google LLC</td>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">안드로이드 푸시 알림 전달 (Firebase Cloud Messaging)</td>
                </tr>
                <tr>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">Apple Inc.</td>
                  <td className="px-2 py-1.5 border border-lilac-soft/60">아이폰 푸시 알림 전달 (Apple Push Notification service)</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-12 text-text-light">
            ※ 해외 업체로의 개인정보 이전은 제6조의2에서 안내합니다.
          </p>
        </Article>

        <Article title="제6조의2 (개인정보의 국외 이전)">
          회사는 회원과 맺은 서비스 이용계약을 이행하기 위해 아래와 같이
          개인정보 처리를 해외 업체에 위탁하고 있으며, 「개인정보 보호법」
          제28조의8 제1항 제3호에 따라 다음 사항을 공개합니다.
          <div className="mt-3 space-y-2">
            {OVERSEAS_TRANSFERS.map((t) => (
              <div
                key={t.to}
                className="px-3 py-2 border border-lilac-soft/60 rounded-xl text-12"
              >
                <p className="font-bold break-words">받는 자: {t.to}</p>
                <ul className="mt-1 space-y-0.5 text-text-light break-words">
                  <li>연락처: {t.contact}</li>
                  <li>이전 국가: {t.country}</li>
                  <li>이전 항목: {t.items}</li>
                  <li>이전 시기와 방법: {t.when}</li>
                  <li>이용 목적: {t.purpose}</li>
                  <li>보관 기간: {t.period}</li>
                  <li>거부 방법과 효과: {t.refuse}</li>
                </ul>
              </div>
            ))}
          </div>
          <ul className="list-disc pl-5 mt-3 space-y-1">
            <li>회원 식별자, 로그인 시 받은 닉네임·이름, 연락처는 AI 업체에 보내지
              않습니다.
              생년월일은 날짜 그대로가 아니라 사주 간지와 나이로 바꿔
              보냅니다.</li>
            <li>거부 요청은 개인정보 보호책임자(제10조)에게 이메일로 보내면 확인 후
              처리 결과를 알려 드립니다. 남은 기기 등록 정보의 삭제도 같은 방법으로
              요청할 수 있습니다. 회원 탈퇴 시 회사에 저장된 정보는 제4조에 따라
              파기합니다.</li>
            <li>광고 성과 측정을 위한 Meta 전송은 제8조의2에서 안내합니다.</li>
          </ul>
        </Article>

        <Article title="제7조 (회원의 권리와 행사 방법)">
          <ol className="list-decimal pl-5 space-y-1">
            <li>회원은 마이페이지에서 본인 정보를 열람하고 사주 정보를 수정할 수 있으며, 회원
              탈퇴 메뉴를 통해 삭제를 요청할 수 있습니다. 탈퇴 후 보관되는 정보는 제4조를
              따릅니다.</li>
            <li>탈퇴 시 카카오 계정은 연결을 해제(unlink)하고, Apple 계정은 보관
              중인 인증 토큰으로 연결을 해제(revoke)합니다. 연결 해제에
              실패하면(카카오 연결이 이미 해제된 경우 제외) 탈퇴가 완료되지 않으며 다시
              시도하도록 안내합니다. 다만 보관 중인 Apple 인증 토큰 정보가 없으면 연결
              해제 없이 탈퇴가 처리되므로, 이 경우 회원이 Apple 계정 설정에서 직접
              연결을 해제할 수 있습니다.</li>
            <li>민감정보 처리 동의는 마이 &gt; 동의 관리에서 언제든 끌 수 있고, 1:1
              문의나 이메일로도 철회할 수 있습니다. 철회하면 동의하지 않기를 확정한 것과
              같이 저장된 상담 대화를 삭제하며, 다시 동의할 때까지 상담 등 서비스를
              이용할 수 없습니다. 이용약관 동의의 철회는 회원 탈퇴로 합니다.</li>
            <li>
              광고성 정보 수신 동의는 선택이며, 동의하지 않아도 서비스를 이용할 수 있습니다. 앱의 마이
              &gt; 알림 설정, 광고 알림의 수신거부 버튼 또는 그 알림으로 연 화면의 수신거부 버튼으로
              언제든 철회할 수 있고, 알림을 통한 수신거부에는 로그인이 필요하지 않습니다.
            </li>
            <li>이메일(oneulcard@gmail.com)을 통해서도 열람·정정·삭제·처리정지
              요청이 가능합니다.</li>
          </ol>
        </Article>

        <Article title="제7조의2 (만 14세 미만 아동의 개인정보)">
          본 서비스는 만 14세 이상 이용자를 대상으로 합니다. 회원은 동의 화면에서
          만 14세 이상임을 확인하며, 회원이 본인 정보로 입력한 생년월일이 만 14세
          미만이면 회사는 그 입력을 받지 않습니다. 회사는 만 14세 미만 아동의
          개인정보를 수집하지 않으며, 만 14세 미만임이 확인된 경우 수집된 정보는
          지체 없이 파기합니다. 법정대리인은 아동의 개인정보에 대한
          열람·정정·삭제·처리정지를 언제든 요청할 수 있습니다.
        </Article>

        <Article title="제8조 (쿠키의 사용)">
          회사는 회원의 로그인 상태 유지와 게스트 식별, 광고 성과 측정, 친구 초대 확인을 위해
          다음 쿠키를 사용합니다.
          <ul className="list-disc pl-5 mt-2 space-y-1">
            <li><b>byeolkong_anon_id</b>: 익명 식별자 (HttpOnly, Secure, SameSite=Lax)</li>
            <li><b className="break-words">byeolkong_user_id</b>: 로그인 후 회원 식별자 (HttpOnly, Secure,
              SameSite=Lax)</li>
            <li><b className="break-words">byeolkong_oauth_state, byeolkong_apple_state</b>: 웹 로그인 요청 위조 방지용 값, 5분간 유효 (HttpOnly, Secure,
              SameSite=Lax)</li>
            <li><b className="break-words">byeolkong_acq</b>: 광고·홍보 링크로 처음 방문한 때의 유입 경로(광고 클릭 식별자, UTM 등),
              최대 30일간 유효 (SameSite=Lax)</li>
            <li><b className="break-words">byeolkong_ref</b>: 친구 초대 링크로 들어온 사실(초대 코드),
              최대 7일 유효 (SameSite=Lax)</li>
            <li><b>_fbp, _fbc</b>: Meta 광고 성과 측정 쿠키 (제8조의2 참고)</li>
          </ul>
          <p className="mt-2">
            또한 서비스 개선을 위해 방문한 페이지 경로와 유입 경로를 위 익명
            식별자 기준으로 기록합니다.
          </p>
          <p className="mt-2">
            회원은 브라우저 설정을 통해 쿠키를 차단할 수 있으나, 일부 기능
            이용에 제한이 있을 수 있습니다.
          </p>
          <p className="mt-2">
            앱에는 푸시 알림 도구가 포함되어, 로그인했고 기기에서 알림이 허용되면 기기 푸시 토큰과 앱
            설치 식별자를 생성·전송하며 이후 자동으로 갱신할 수 있습니다. 기기 설정에서 알림을 끄면
            알림이 표시되지 않지만, 이미 등록된 정보의 보관이나 자동 갱신까지 멈추지는 않습니다. 자동
            전송을 멈추려면 앱에서 로그아웃한 뒤 앱을 삭제하고, 회사에 저장된 정보의 삭제는 제7조의
            방법으로 요청할 수 있습니다. 앱을 마지막으로 연 일시와 알림을 눌러 연 일시는 알림 설정과
            관계없이 로그인한 상태에서 자동으로 기록되며, 로그아웃한 상태에서는 기록되지 않습니다.
          </p>
        </Article>

        <Article title="제8조의2 (행태정보의 수집·이용·제공 및 거부)">
          <p>
            회사는 웹사이트의 광고 성과를 측정하고 광고를 최적화하기 위해 Meta
            Platforms, Inc.(미국)에 다음 정보를 보냅니다. 앱에서는 보내지 않습니다.
          </p>
          <ol className="list-decimal pl-5 mt-2 space-y-1">
            <li>브라우저 픽셀: 웹사이트에 설치된 Meta 픽셀이 페이지를 열 때마다
              브라우저에서 Meta로 직접 보냅니다.
              <ul className="list-disc pl-5 mt-1 space-y-0.5 text-text-light">
                <li>항목: 방문한 페이지 주소와 시각, 광고 측정 쿠키(_fbp·_fbc), 접속 IP,
                  브라우저 정보</li>
              </ul>
            </li>
            <li>서버 전송(Meta 전환 API): 아래 일이 있을 때 회사 서버가 Meta 서버로
              암호화된 네트워크(API)를 통해 보냅니다.
              <ul className="list-disc pl-5 mt-1 space-y-0.5 text-text-light">
                <li>보내는 때: 회원가입, 생년월일 첫 저장, 무료 체험 완료, 별이 부족하다는
                  안내나 충전 화면이 열릴 때, 결제</li>
                <li>항목: 일어난 일의 종류와 시각, 중복 확인용 번호, 페이지 주소, 결제
                  금액(결제일 때), 광고 측정 쿠키(_fbp·_fbc) 값 또는 유입 기록의 광고 클릭
                  식별자로 만든 값, 접속 IP, 브라우저 정보</li>
                <li>회원 번호와 그 해시, 이름, 연락처, 상담 내용은 보내지 않습니다.</li>
              </ul>
            </li>
            <li>받는 자와 연락처: Meta Platforms, Inc. (미국) — Meta
              개인정보처리방침(https://www.facebook.com/privacy/policy/)에 안내된
              문의 경로</li>
            <li>보관 기간: 회사는 유입 기록을 회원 탈퇴 시까지 보관합니다(탈퇴 후
              보관은 제4조). Meta 쪽 보관은 Meta 정책에 따릅니다.</li>
            <li>거부 방법
              <ul className="list-disc pl-5 mt-1 space-y-0.5 text-text-light">
                <li>브라우저에서 쿠키를 차단하거나 추적 방지 기능을 켜면 픽셀 수집과
                  쿠키 값 전송이 제한됩니다.</li>
                <li>서버 전송은 쿠키 차단만으로 모두 막히지 않습니다. 마이 &gt; 1:1 문의나
                  이메일(oneulcard@gmail.com)로 요청하면 그 회원에 대한 서버 전송을
                  멈춥니다. 앱으로 이용하면 보내지 않습니다.</li>
                <li>Meta(페이스북·인스타그램) 계정의 광고 설정에서, 광고 파트너
                  활동 정보를 맞춤형 광고에 쓰지 않도록 설정할 수 있습니다.</li>
                <li>거부해도 서비스 이용에는 제한이 없습니다.</li>
              </ul>
            </li>
          </ol>
        </Article>

        <Article title="제9조 (개인정보의 안전성 확보 조치)">
          <ol className="list-decimal pl-5 space-y-1">
            <li>전송 구간 암호화(HTTPS/TLS)</li>
            <li>비밀번호 미저장. 카카오 OAuth 토큰은 회사 서버에 저장하지 않으며,
              Apple 연결 해제용 인증 토큰은 암호화(AES-256-GCM)하여 저장</li>
            <li>개인정보 처리 인원의 최소화 및 접근 권한 관리</li>
            <li>데이터베이스 접근 통제 및 정기 점검</li>
          </ol>
        </Article>

        <Article title="제10조 (개인정보 보호책임자)">
          <p>성명: 이건희</p>
          <p>직책: 대표</p>
          <p>이메일: oneulcard@gmail.com</p>
          <p>대표전화: 0502-1924-6473</p>
        </Article>

        <Article title="제11조 (권익침해 구제 방법)">
          개인정보 침해에 대한 신고 및 상담이 필요한 경우 아래 기관에
          문의하실 수 있습니다.
          <ul className="list-disc pl-5 mt-2 space-y-1">
            <li>개인정보침해신고센터 (privacy.go.kr / 국번없이 182)</li>
            <li>개인정보분쟁조정위원회 (kopico.go.kr / 1833-6972)</li>
            <li>대검찰청 사이버수사과 (spo.go.kr / 02-3480-3573)</li>
            <li>경찰청 사이버수사국 (ecrm.cyber.go.kr / 국번없이 182)</li>
          </ul>
        </Article>

        <Article title="제12조 (개인정보처리방침의 변경)">
          본 방침은 법령, 정책 또는 보안 기술의 변경에 따라 수정될 수
          있으며, 변경 시 시행 7일 전부터 서비스 화면에 공지합니다. 회원에게
          중대한 영향을 미치는 변경의 경우 30일 전 공지합니다. 회원의 동의가
          필요한 처리를 새로 하거나 바꿀 때는 동의 화면에서 다시 동의를 받습니다.
        </Article>

        <Article title="부록 (생성형 AI 서비스의 개인정보 처리)">
          <ol className="list-decimal pl-5 space-y-1">
            <li>처리하는 정보: 회원이 상담에 입력한 글(고민·대화)과 생성형 AI가 만든
              답변·풀이. 답변을 만들 때 앞선 대화를 함께 보내 맥락을 이어 갑니다.</li>
            <li>이용하는 AI: OpenAI(답변·풀이 생성), Anthropic(위기 표현 판정, 글자
              오류 고치기). 받는 곳과 보관 기간은 제6조의2를 따릅니다.</li>
            <li>AI 학습: 회사는 회원이 입력한 글과 AI 답변을 AI 모델 학습에 쓰지
              않으며, 두 업체 모두 데이터 공유(학습 이용)를 꺼 둔 상태로 이용합니다.
              학습에 쓰지 않으므로 따로 거부할 절차는 없으며, AI 처리 자체를 원하지
              않으면 제6조의2의 방법으로 거부할 수 있습니다.</li>
            <li>입력할 때 주의: 상담에 주민등록번호, 연락처, 주소, 계좌번호 등 상담에
              필요 없는 개인정보나 다른 사람을 알아볼 수 있는 정보를 적지 마세요.
              마음·건강 이야기는 민감정보 처리 동의(제3조의2)에 따라 처리합니다.</li>
            <li>부적절한 답변 신고·이의제기: AI 답변이 부적절하거나 사실과 다르면 마이
              &gt; 1:1 문의나 이메일(oneulcard@gmail.com)로 알려 주세요. 회사는
              확인 후 결과를 안내합니다.</li>
          </ol>
        </Article>

        <div className="text-12 text-text-light pt-6 border-t border-lilac-soft/40 space-y-2">
          <p>부칙: 본 방침은 {SHIM_DATE}부터 시행됩니다.</p>
          <p>
            개정 이력: {SHIM_DATE} 개정 — 친구 초대 항목·쿠키 추가(제1조·제3조·제4조·제8조)
          </p>
          <p>
            {CONSENT_REVISION_DATE}{" "}개정 — 처리 근거를 &lsquo;동의 없이 처리하는
            개인정보&rsquo;와 &lsquo;동의를 받아 처리하는 개인정보&rsquo;로 나눔(제3조),
            운영자 열람(제3조), 민감정보 조항 신설(제3조의2), 약관 동의 기록·앱
            결제 항목(제1조), 재가입 혜택 해시 보관 3년·위기 기록 탈퇴 시
            삭제·미동의 시 대화 삭제(제4조·제5조의2), 위탁과 국외 이전 표의 받는
            자 연락처·거부 방법(제6조·제6조의2), 만 14세 확인(제7조의2), Meta
            전송 안내 보강(제8조의2), 생성형 AI 부록 신설.
          </p>
        </div>
      </div>
    </>
  );
}

function Article({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="text-14 font-bold text-eye-purple mb-1.5">{title}</h2>
      <div className="text-eye-purple/95 text-13 leading-[1.7]">
        {children}
      </div>
    </section>
  );
}
