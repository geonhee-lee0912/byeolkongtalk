import { test } from "node:test";
import assert from "node:assert/strict";
import { UI_EVENTS, isUiEvent } from "./ui-events.ts";

const MBTI_EVENTS = [
  "saju_mbti_started", "saju_mbti_birth", "saju_mbti_completed",
  "saju_mbti_shared", "saju_mbti_shared_view", "saju_mbti_retry",
] as const;

test("UI_EVENTS — MBTI 이벤트 6종 포함", () => {
  for (const e of MBTI_EVENTS) {
    assert.ok((UI_EVENTS as readonly string[]).includes(e), `missing: ${e}`);
  }
});

test("UI_EVENTS — 웹 '앱 받기' 누름이 등록돼 있다", () => {
  assert.equal(isUiEvent("app_install_clicked"), true);
});

test("UI_EVENTS — 친구 초대 공유 버튼 누름이 등록돼 있다", () => {
  assert.equal(isUiEvent("invite_share_clicked"), true);
});

test("UI_EVENTS — 쇼츠 안내 칸 누름이 등록돼 있다", () => {
  assert.equal(isUiEvent("shorts_tile_clicked"), true);
});

test("isUiEvent — MBTI 이벤트 통과, 오타 거부", () => {
  assert.equal(isUiEvent("saju_mbti_completed"), true);
  assert.equal(isUiEvent("saju_mbti_finish"), false);
});

test("UI_EVENTS — 별마루 계측 4종이 등록돼 있다", () => {
  for (const e of [
    "byeolmaru_day_selected",
    "byeolmaru_slot_clicked",
    "byeolmaru_no_profile",
    "byeolmaru_need_login",
  ]) {
    assert.equal(isUiEvent(e), true, `${e} 가 UI_EVENTS 에 없다`);
  }
});

test("UI_EVENTS — 별마루 ② 페이월 이벤트가 등록돼 있다", () => {
  assert.equal(isUiEvent("byeolmaru_gate_shown"), true);
  assert.equal(isUiEvent("byeolmaru_trial_started"), true);
  assert.equal(isUiEvent("byeolmaru_subscribe_clicked"), true);
  assert.equal(isUiEvent("byeolmaru_subscribe_completed"), true);
});

// 2026-10-11 체험 중 구독 노출 — 구독 실패(402·500·network) 계측. /api/event 가 allowlist 로 거르므로 여기 없으면 서버가 버린다.
test("UI_EVENTS — 별마루 구독 실패(byeolmaru_subscribe_failed)가 등록돼 있다", () => {
  assert.equal(isUiEvent("byeolmaru_subscribe_failed"), true);
});

// 구독 선택지 노출 = 클릭의 분모(체험 전 링크·체험 중 넛지·체험 후 배너/절단선/받은 글 안내). 없으면 서버가 버려 전환율이 무한대로 읽힌다.
test("UI_EVENTS — 별마루 구독 선택지 노출(byeolmaru_subscribe_offer_shown)이 등록돼 있다", () => {
  assert.equal(isUiEvent("byeolmaru_subscribe_offer_shown"), true);
});

// P5-4 T3 — 미끼 당일 접힘(slot별) 닫기 클릭 계측.
test("UI_EVENTS — 별마루 미끼 닫기(당일 접힘) 이벤트가 등록돼 있다", () => {
  assert.equal(isUiEvent("byeolmaru_gate_dismissed"), true);
});

// P5-3 T5 — 허브 "무료로 더 볼 것" 목록 3종(오늘 타로·사주 MBTI·별 인연 지도) 행 클릭.
test("UI_EVENTS — 별마루 무료 목록 3종 클릭 이벤트가 등록돼 있다", () => {
  assert.equal(isUiEvent("byeolmaru_free_item_clicked"), true);
});

// 2026-10-02 생일 벽 인라인 입력 — 자리별 "클릭 → 저장" 판독.
test("UI_EVENTS — 생일 입력 팝업 이벤트 2종이 등록돼 있다", () => {
  assert.equal(isUiEvent("birth_prompt_clicked"), true);
  assert.equal(isUiEvent("birth_prompt_saved"), true);
});

// 2026-10-03 구매 칸 벽 계측 — 벽 노출 → 카카오 클릭 / 생일 저장 깔때기(surface 로 birth_prompt_* 와 잇는다).
test("UI_EVENTS — 구매 칸 벽 노출·카카오 클릭 이벤트 2종이 등록돼 있다", () => {
  assert.equal(isUiEvent("picker_gate_shown"), true);
  assert.equal(isUiEvent("picker_login_clicked"), true);
});

// 2026-10-04 타로톡 인챗 결제 제안 계측 — 제안 노출 → 탭 (spec 2026-10-04-타로톡-인챗결제-대화길이 §3-7).
test("UI_EVENTS — 인챗 제안 노출·탭 이벤트 2종이 등록돼 있다", () => {
  assert.equal(isUiEvent("inchat_offer_shown"), true);
  assert.equal(isUiEvent("inchat_offer_clicked"), true);
});

// 2026-10-04 Meta AddToCart 원천 = 잔액 부족 확인 모달 노출. /api/event 가 allowlist 로 거르므로 여기 없으면 서버가 버린다.
test("UI_EVENTS — 잔액 부족 모달 노출(paywall_shown)이 등록돼 있다", () => {
  assert.equal(isUiEvent("paywall_shown"), true);
});

// 2026-10-09 메뉴판 반반 고장 감시 — 지갑 조회 실패. /api/event 가 allowlist 로 거르므로 여기 없으면 서버가 버린다.
test("UI_EVENTS — 지갑 조회 실패(wallet_fetch_failed)가 등록돼 있다", () => {
  assert.equal(isUiEvent("wallet_fetch_failed"), true);
});

// 2026-10-05 메뉴판·별경제 계측 — 메뉴 노출 → 상품 탭 → 비교 → 동의 · 맛보기 끝 이어서 깊게 (spec §8).
test("UI_EVENTS — 메뉴판·이어서 깊게 이벤트 6종이 등록돼 있다", () => {
  for (const e of [
    "tarot_menu_viewed",
    "tarot_product_selected",
    "tarot_compare_opened",
    "tarot_compare_confirmed",
    "teaser_upsell_shown",
    "teaser_upsell_clicked",
  ]) {
    assert.equal(isUiEvent(e), true, `${e} 가 UI_EVENTS 에 없다`);
  }
});

test("UI_EVENTS — 입구 반반(로그인 전 맛보기) 이벤트 10종", () => {
  for (const e of [
    "home_tag_clicked",
    "cards_revealed",
    "login_sheet_shown",
    "login_kakao_clicked",
    "login_sheet_dismissed",
    "login_fail_shown",
    "pending_draw_resumed",
    "pending_draw_missing",
    "returning_short_shown",
    "concern_safety_banner_shown",
  ]) {
    assert.equal(isUiEvent(e), true, `${e} 가 UI_EVENTS 에 없다`);
  }
});

test("UI_EVENTS — 애플 로그인 버튼 이벤트(앱 ①)", () => {
  assert.equal(isUiEvent("login_apple_clicked"), true);
});

// 2026-11-28 타로 대화 화면 하단 '대화 마무리하고 결과 보기' 링크 — 누름 기록. 없으면 /api/event 가 버려 링크를 안 누른 것처럼 보인다
test("UI_EVENTS — 타로 마무리 링크 누름(finish_link_clicked)이 등록돼 있다", () => {
  assert.equal(isUiEvent("finish_link_clicked"), true);
});

// 가이드(검색 글) → 상담·다음 글 연결 계측. 없으면 서버가 버려 글이 손님을 데려오는지 못 잰다.
test("UI_EVENTS — 가이드 이어서 묻기·같이 보기 클릭이 등록돼 있다", () => {
  assert.equal(isUiEvent("guide_ask_clicked"), true);
  assert.equal(isUiEvent("guide_next_clicked"), true);
});
