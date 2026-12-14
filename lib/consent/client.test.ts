import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CONSENT_REQUIRED_EVENT,
  handleConsentRequired,
  isConsentRequiredBody,
  isGateExemptPath,
  refusalPrimaryAction,
  supportPrefillUrl,
} from "./client.ts";

// 동의 화면을 띄우지 않는 화면(설계 §6-2 허용 목록). 그 밖은 다 막는다.
test("허용 목록: 문서·탈퇴·문의·운영자·로그인·광고 수신 철회(알림 설정·수신거부)는 게이트 밖", () => {
  for (const p of ["/terms", "/privacy", "/terms/history", "/terms/history/2026-12-11", "/privacy/history/2026-12-11", "/refund", "/mypage", "/login", "/mypage/support", "/mypage/support/new", "/mypage/support/abc", "/mypage/legal", "/mypage/consent", "/mypage/notifications", "/push/unsubscribe", "/admin", "/admin/users", "/api/consent"]) {
    assert.equal(isGateExemptPath(p), true, p);
  }
});

test("그 밖은 다 막는다 — 마이 하위 화면·홈·상담·별마루·/start", () => {
  for (const p of ["/tarot", "/", "/start", "/byeolmaru", "/mypage/payments", "/mypage/notificationsx", "/mypage/notifications/x", "/push", "/push/unsubscribex", "/mypage/legalx", "/mypage/consentx", "/mypage/consent/x", "/termsx", "/administrator", "/supportx"]) {
    assert.equal(isGateExemptPath(p), false, p);
  }
});

test("거부 시트 첫 버튼: 결제 이력 → 환불, 신규 → 가입 취소, 기존 무결제 → 돌아가기", () => {
  assert.equal(refusalPrimaryAction({ isNewMember: false, hasPayments: true }), "refund");
  assert.equal(refusalPrimaryAction({ isNewMember: true, hasPayments: true }), "refund");
  assert.equal(refusalPrimaryAction({ isNewMember: true, hasPayments: false }), "cancel_signup");
  assert.equal(refusalPrimaryAction({ isNewMember: false, hasPayments: false }), "back");
});

test("환불 문의 미리 채움 주소", () => {
  assert.equal(
    supportPrefillUrl(),
    `/mypage/support/new?category=refund&title=${encodeURIComponent("환불 요청")}&body=${encodeURIComponent("약관 동의 거부에 따른 남은 유료 별 환불 요청")}`,
  );
});

test("403 consent_required 본문만 동의 필요로 본다", () => {
  assert.equal(isConsentRequiredBody(403, { error: "consent_required", missing: ["terms"] }), true);
  assert.equal(isConsentRequiredBody(403, { error: "csrf_blocked" }), false);
  assert.equal(isConsentRequiredBody(400, { error: "consent_required" }), false);
  assert.equal(isConsentRequiredBody(403, null), false);
});

function withWindow(fn: (events: Event[]) => Promise<void>) {
  return async () => {
    const target = new EventTarget();
    const events: Event[] = [];
    target.addEventListener(CONSENT_REQUIRED_EVENT, (e) => events.push(e));
    (globalThis as { window?: unknown }).window = target;
    try {
      await fn(events);
    } finally {
      delete (globalThis as { window?: unknown }).window;
    }
  };
}

test(
  "handleConsentRequired: 403 consent_required → true + 이벤트 1회, 본문은 호출부가 다시 읽을 수 있다",
  withWindow(async (events) => {
    const res = new Response(JSON.stringify({ error: "consent_required", missing: ["sensitive"] }), { status: 403 });
    assert.equal(await handleConsentRequired(res), true);
    assert.equal(events.length, 1);
    assert.deepEqual((events[0] as CustomEvent).detail, { missing: ["sensitive"] });
    assert.deepEqual(await res.json(), { error: "consent_required", missing: ["sensitive"] });
  }),
);

test(
  "handleConsentRequired: 403 다른 오류·200·본문 깨짐 → false, 이벤트 없음",
  withWindow(async (events) => {
    assert.equal(await handleConsentRequired(new Response(JSON.stringify({ error: "csrf_blocked" }), { status: 403 })), false);
    assert.equal(await handleConsentRequired(new Response(JSON.stringify({ ok: true }), { status: 200 })), false);
    assert.equal(await handleConsentRequired(new Response("not json", { status: 403 })), false);
    assert.equal(events.length, 0);
  }),
);
