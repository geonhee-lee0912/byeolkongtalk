// 계약: 광고 동의를 받는 세 곳은 쓰는 정보·보관·거부권 두 줄을 같이 보인다(운영자 11-22 알림-5-5A → 12-12 한 줄로 — 글자 그대로).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const CHECK = "components/push/AdConsentCheck.tsx";

test("두 줄은 승인된 글 그대로", () => {
  const s = src(CHECK);
  assert.ok(s.includes('"푸시 토큰 · 생년월일·태어난 시·성별 · 구독 상태 · 앱을 연 시각 · 최근 상담 시각과 종료 여부"'));
  assert.ok(s.includes(">쓰는 정보:</span> {AD_CONSENT_USED_INFO}"));
  assert.ok(
    s.includes(
      '"동의 안 해도 서비스는 그대로야 · 끄거나 탈퇴하면 광고엔 더 안 써"',
    ),
  );
});

test("체크칸·광고만 묻는 시트·알림 설정이 모두 두 줄을 그린다", () => {
  for (const f of [CHECK, "components/push/PushAskSheet.tsx", "app/mypage/notifications/page.tsx"]) {
    assert.match(src(f), /<AdConsentUse( howToOff=\{false\})? \/>/, f);
  }
  // 동의를 받는 두 곳(체크칸·광고만 묻는 시트)은 끄는 법까지 붙인다 — 빼는 건 알림 설정 화면뿐
  assert.match(src("components/push/PushAskSheet.tsx"), /<AdConsentUse \/>/);
  assert.match(src(CHECK), /\{howToOff \? `\$\{AD_CONSENT_USE_NOTE\} · \$\{AD_CONSENT_HOW_TO_OFF\}`/);
});
