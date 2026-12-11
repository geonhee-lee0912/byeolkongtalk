import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) =>
  readFileSync(new URL(`../../${p}`, import.meta.url), "utf8").replace(/\s+/g, " ");

test("AI 고지: 타로·사주 채팅 화면 첫머리 한 줄", () => {
  for (const f of ["app/tarot/reading/page.tsx", "app/(consultations)/saju/reading/page.tsx"]) {
    assert.ok(read(f).includes("별콩이의 답은 생성형 AI가 만들어"), f);
  }
});

// 타로·사주 상담 공유 이미지는 상담 결과 공유를 닫으며(12-11) AI가 쓴 한마디 없이 사이트 기본 그림만 낸다 — 'AI 생성' 표기가 쓸 데가 없다.
// AI 글이 다시 들어가면 이 잠금을 'AI 생성' 표기 검사로 되돌릴 것
test("AI 고지: 상담 공유 이미지에는 AI가 쓴 글이 없다(사이트 기본 그림)", () => {
  for (const f of ["app/api/og/tarot/[readingId]/route.tsx", "app/api/og/saju/[readingId]/route.tsx"]) {
    assert.ok(read(f).includes("return OpengraphImage();"), f);
    assert.ok(!read(f).includes("messages"), f);
  }
});

test("AI 고지: 우리 사이 상담·이어 묻기 채팅에도 한 줄", () => {
  for (const f of ["components/relationship/ThreadChat.tsx", "components/continuation/ContinuationModal.tsx"]) {
    assert.ok(read(f).includes("별콩이의 답은 생성형 AI가 만들어"), f);
  }
});

// Task 11 — 약관·처리방침·민감정보 동의서 개정 문구 잠금(설계 2026-12-10 §5 D1~D20)
const TERMS = "components/legal/TermsBody.tsx";
const PRIVACY = "components/legal/PrivacyBody.tsx";
const SENSITIVE = "components/legal/SensitiveConsentBody.tsx";
const ENTRIES = ["app/login/page.tsx", "app/fortune/byeoljari/page.tsx", "app/fortune/byeoljari/[shareId]/page.tsx"];

test("법정 문서·입구: 금지 문구가 없다", () => {
  const banned = ["계속 이용하면 변경에 동의", "동의한 것으로 간주", "본점 소재지", "자동 소멸", "대화 요약", "별콩톡 앱 출시일"];
  for (const f of [TERMS, PRIVACY, SENSITIVE, ...ENTRIES]) {
    const s = read(f);
    for (const b of banned) assert.ok(!s.includes(b), `${f}: ${b}`);
  }
});

test("이용약관: AI 고지·면책 단서·관할·만 14세", () => {
  const s = read(TERMS);
  for (const must of ["생성형 AI", "고의 또는 과실", "민사소송법", "만 14세"]) assert.ok(s.includes(must), must);
  assert.ok(!s.includes("위 시행일부터 이용약관이 바뀝니다"), "지난 변경 예고문");
});

test("처리방침: 두 칸 구성·AI 업체·국외 이전 표·Meta·보관 기간", () => {
  const s = read(PRIVACY);
  for (const must of ["동의 없이 처리하는 개인정보", "동의를 받아 처리하는 개인정보", "OpenAI", "Anthropic", "Meta Platforms", "만 14세", "생성형 AI"]) {
    assert.ok(s.includes(must), must);
  }
  // 국외 이전 표 — 받는 자 연락처와 거부 방법·절차·효과(제28조의8 ②)
  assert.ok(s.includes("연락처: {t.contact}"), "국외 이전 표 연락처 칸");
  assert.ok(s.includes("거부 방법과 효과: {t.refuse}"), "국외 이전 표 거부 칸");
  // 재가입 혜택 차단 해시 3년
  assert.ok(/해시[^.]*3년/.test(s), "재가입 해시 3년");
  assert.ok(!/해시[^.]*탈퇴 후 1년/.test(s), "옛 1년 문구");
  // 위기 기록은 탈퇴하거나 동의하지 않아 대화가 삭제되면 같이 삭제
  assert.ok(s.includes("상담 대화가 삭제되면") && s.includes("위기 기록도 함께 바로 삭제"), "위기 기록 탈퇴·거부 삭제");
  assert.ok(!s.includes("위 시행일부터 개인정보처리방침이 바뀝니다"), "지난 변경 예고문");
});

test("민감정보 동의서: 과거 대화 포함·AI 업체·거부 시 대화 삭제 규칙", () => {
  const s = read(SENSITIVE);
  for (const must of ["지금까지 저장된 상담 대화를 포함", "OpenAI", "Anthropic", "7일", "3개월"]) assert.ok(s.includes(must), must);
  assert.ok(/동의하지 않기[^.]*삭제/.test(s), "거부 확정 시 대화 삭제");
});

test("입구 문구: 로그인 화면은 동의 화면 안내, 인연 별자리는 처리방침 안내", () => {
  assert.ok(read("app/login/page.tsx").includes("로그인하면 약관 동의 화면이 나와. 미리 보기"));
  for (const f of ENTRIES.slice(1)) assert.ok(read(f).includes("개인정보처리방침"), f);
});

test("철회·별자리: 동의 관리에서 끄기, 별자리 1년 파기·만 14세 미만 생일 안 받음", () => {
  const p = read(PRIVACY);
  assert.ok(p.includes("마이 &gt; 동의 관리에서 언제든 끌 수 있고"));
  assert.ok(p.includes("이용약관 동의의 철회는 회원 탈퇴로 합니다"));
  assert.ok(p.includes("마지막으로 별이 더해지거나 별자리가 회원 계정에 연결된 날부터 1년이 지나면"));
  assert.ok(p.includes("회원이 만든 별자리 포함"));
  assert.ok(p.includes("만 14세 미만의 생년월일은 받지 않습니다"));
  assert.ok(read(SENSITIVE).includes("마이 &gt; 동의 관리에서 언제든 동의를 끌 수 있으며"));
  // 화면과 문서가 같은 곳을 가리킨다
  assert.ok(read("app/mypage/page.tsx").includes('href="/mypage/consent"'));
});
