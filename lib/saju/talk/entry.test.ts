import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clearSajuTalkDraft,
  readPendingSajuConcern,
  readSajuTalkDraft,
  saveSajuTalkDraft,
  sajuYearTitle,
  SAJU_CONCERN_KEY,
  SAJU_TALK_DRAFT_KEY,
  SAJU_TALK_MIN_LEN,
  SAJU_TALK_MAX_LEN,
} from "./entry.ts";

const store = (v: string | null) => ({ getItem: (k: string) => (k === SAJU_CONCERN_KEY ? v : null) });

test("reads_valid_concern", () => {
  assert.equal(readPendingSajuConcern(store("love")), "love");
  assert.equal(readPendingSajuConcern(store("partner")), "partner");
});
test("rejects_unknown", () => {
  assert.equal(readPendingSajuConcern(store("money")), null);
});
test("missing_is_null", () => {
  assert.equal(readPendingSajuConcern(store(null)), null);
});

test("year_title_december_uses_next_year", () => {
  assert.equal(sajuYearTitle(new Date("2026-11-30T15:00:00Z")), "2027년 흐름");
});
test("year_title_late_january_back_to_default", () => {
  assert.equal(sajuYearTitle(new Date("2027-01-31T15:00:00Z")), "올해·내년 흐름");
});
test("year_title_january_and_june", () => {
  assert.equal(sajuYearTitle(new Date("2027-01-10T03:00:00Z")), "2027년 흐름");
  assert.equal(sajuYearTitle(new Date("2027-06-15T03:00:00Z")), "올해·내년 흐름");
});

// ── 충전 다녀오기 동안 고민 글·깊이·상대를 들고 있는 임시 저장 ──
function memory() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

test("draft_round_trip_same_concern", () => {
  const s = memory();
  saveSajuTalkDraft(s, { concern: "partner", question: "다시 연락 올까", depth: "timing", partnerProfileId: "p2" });
  assert.deepEqual(readSajuTalkDraft(s, "partner"), { question: "다시 연락 올까", depth: "timing", partnerProfileId: "p2" });
  // 상대 생일 모름(null)도 그대로 — 안 골랐음(undefined)과 다르다
  saveSajuTalkDraft(s, { concern: "partner", question: "q", depth: "light", partnerProfileId: null });
  assert.equal(readSajuTalkDraft(s, "partner")?.partnerProfileId, null);
  saveSajuTalkDraft(s, { concern: "love", question: "q", depth: "deep", partnerProfileId: undefined });
  assert.equal(readSajuTalkDraft(s, "love")?.partnerProfileId, undefined);
});

test("draft_other_concern_or_broken_is_ignored", () => {
  const s = memory();
  saveSajuTalkDraft(s, { concern: "love", question: "q", depth: "light", partnerProfileId: undefined });
  assert.equal(readSajuTalkDraft(s, "work"), null);
  for (const bad of ["{", "null", JSON.stringify({ concern: "love", question: 3, depth: "light" }), JSON.stringify({ concern: "love", question: "q", depth: "huge" })]) {
    s.m.set(SAJU_TALK_DRAFT_KEY, bad);
    assert.equal(readSajuTalkDraft(s, "love"), null, bad);
  }
  s.m.set(SAJU_TALK_DRAFT_KEY, JSON.stringify({ concern: "love", question: "가".repeat(600), depth: "light" }));
  assert.equal(readSajuTalkDraft(s, "love")?.question.length, 500);
});

test("draft_clear", () => {
  const s = memory();
  saveSajuTalkDraft(s, { concern: "love", question: "q", depth: "light", partnerProfileId: undefined });
  clearSajuTalkDraft(s);
  assert.equal(readSajuTalkDraft(s, "love"), null);
});

import { readFileSync } from "node:fs";

const noComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

test("draft_cleared_on_logout_and_withdraw", () => {
  const src = (p: string) => noComments(readFileSync(new URL(`../../../${p}`, import.meta.url), "utf8"));
  // 마이페이지 — 로그아웃·탈퇴 둘 다, 거부 시트의 탈퇴도(다른 계정이 같은 탭에서 이전 사람의 고민 글을 보지 않게)
  assert.equal((src("app/mypage/page.tsx").match(/clearSajuTalkDraft\(\s*sessionStorage\s*\)/g) ?? []).length, 2);
  assert.equal((src("components/consent/RefusalSheet.tsx").match(/clearSajuTalkDraft\(\s*sessionStorage\s*\)/g) ?? []).length, 1);
});

// ① 고민 적기 → ② 풀이 고르기 — ①에서 넘길 땐 깊이를 아직 안 골랐다(null). 글 길이 기준은 10~500
test("draft_depth_may_be_unpicked", () => {
  const s = memory();
  saveSajuTalkDraft(s, { concern: "work", question: "이직해도 될까 고민이야", depth: null, partnerProfileId: undefined });
  assert.deepEqual(readSajuTalkDraft(s, "work"), { question: "이직해도 될까 고민이야", depth: null, partnerProfileId: undefined });
  assert.equal(SAJU_TALK_MIN_LEN, 10);
  assert.equal(SAJU_TALK_MAX_LEN, 500);
});

// 혼자 보는 고민도 누구 사주로 볼지 고른다(내 사주가 기본) — 충전하러 다녀와도 고른 사람이 남게(운영자 12-13)
test("draft_keeps_subject_profile", () => {
  const s = memory();
  saveSajuTalkDraft(s, { concern: "work", question: "엄마 일 고민이야", depth: "light", partnerProfileId: undefined, subjectProfileId: "p9" });
  assert.equal(readSajuTalkDraft(s, "work")?.subjectProfileId, "p9");
  saveSajuTalkDraft(s, { concern: "work", question: "엄마 일 고민이야", depth: "light", partnerProfileId: undefined });
  assert.equal(readSajuTalkDraft(s, "work")?.subjectProfileId, undefined);
});

// ② → '고민 다시 적기'(①) → ② 로 돌아와도 고른 사람이 남게 — ①이 임시 저장을 다시 쓸 때 함께 들고 간다(Codex 리뷰 #156)
test("concern_page_keeps_subject_when_rewriting_draft", () => {
  const s = noComments(readFileSync(new URL("../../../app/(consultations)/saju/concern/page.tsx", import.meta.url), "utf8"));
  assert.match(s, /Pick<SajuTalkDraft, "depth" \| "partnerProfileId" \| "subjectProfileId">/);
  assert.match(s, /subjectProfileId: draft\.subjectProfileId/);
});
