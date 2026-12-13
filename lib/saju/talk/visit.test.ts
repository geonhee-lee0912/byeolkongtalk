import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveSajuTalkVisit, visitForPrompt, type PrevSajuReading, type SajuTalkVisit } from "./visit.ts";

const NOW = new Date("2026-12-13T03:00:00Z");
// q 는 읽기 쉬우라고 남긴 자리 — 차례 판정은 질문 글을 보지 않는다(저장도 안 한다)
const r = (id: string, tag: string | null, _q: string, at: string): PrevSajuReading => ({
  id,
  emotion_tag: tag,
  created_at: at,
});

test("first_when_no_prev", () => {
  const v = resolveSajuTalkVisit([], "love", NOW, true);
  assert.equal(v.kind, "first");
  assert.equal(v.sameMonth, false);
  assert.equal(v.subjectIsSelf, true);
});

test("same_when_latest_same_concern", () => {
  const v = resolveSajuTalkVisit([r("a", "saju_talk:love", "그 사람 마음", "2026-12-01T00:00:00Z")], "love", NOW, true);
  assert.equal(v.kind, "same");
  assert.equal(v.prevReadingId, "a");
  // 고민 글은 saju_data 에 담지 않는다 — 동의 철회 삭제가 saju_data 를 안 본다(참조만)
  assert.equal("prevQuestion" in v, false);
  assert.equal("prevClosing" in v, false);
});

test("same_uses_newest_same_concern_even_if_latest_is_other", () => {
  const v = resolveSajuTalkVisit(
    [
      r("new", "saju_talk:work", "이직", "2026-12-10T00:00:00Z"),
      r("old", "saju_talk:love", "연애 질문", "2026-11-01T00:00:00Z"),
    ],
    "love",
    NOW,
    true,
  );
  assert.equal(v.kind, "same");
  assert.equal(v.prevReadingId, "old");
});

test("other_when_only_other_concern", () => {
  const v = resolveSajuTalkVisit([r("a", "saju_talk:work", "이직", "2026-12-01T00:00:00Z")], "love", NOW, false);
  assert.equal(v.kind, "other");
  assert.equal(v.prevReadingId, undefined);
  assert.equal(v.subjectIsSelf, false);
});

test("old_july_consult_counts_as_other", () => {
  const v = resolveSajuTalkVisit([r("a", "그 사람 마음이 궁금해", "q", "2026-07-20T00:00:00Z")], "love", NOW, true);
  assert.equal(v.kind, "other");
});

test("same_month_flag", () => {
  const same = resolveSajuTalkVisit([r("a", "saju_talk:love", "q", "2026-12-02T00:00:00Z")], "love", NOW, true);
  assert.equal(same.sameMonth, true);
  const last = resolveSajuTalkVisit([r("a", "saju_talk:love", "q", "2026-11-20T00:00:00Z")], "love", NOW, true);
  assert.equal(last.sameMonth, false);
  // KST 자정 경계: 11-30 15:00Z = 12-01 00:00 KST
  const edge = resolveSajuTalkVisit([r("a", "saju_talk:love", "q", "2026-11-30T15:00:00Z")], "love", NOW, true);
  assert.equal(edge.sameMonth, true);
  const before = resolveSajuTalkVisit([r("a", "saju_talk:love", "q", "2026-11-30T14:59:00Z")], "love", NOW, true);
  assert.equal(before.sameMonth, false);
});

// ── 채팅 때 지난 상담을 읽어 프롬프트용 차례로 ──
const SAME: SajuTalkVisit = { kind: "same", subjectIsSelf: true, prevReadingId: "p", sameMonth: true };
const msgs = [
  { role: "user" as const, content: "고마워" },
  { role: "assistant" as const, content: "천천히 와도 괜찮아." },
];

test("prompt_visit_same_reads_question_and_closing", () => {
  const v = visitForPrompt(SAME, { question: "지난번 질문", has_sensitive: false }, msgs);
  assert.equal(v.kind, "same");
  assert.equal(v.sameMonth, true);
  assert.equal(v.prevQuestion, "지난번 질문");
  assert.equal(v.prevClosing, "천천히 와도 괜찮아.");
});

test("prompt_visit_sensitive_prev_skips_closing", () => {
  const v = visitForPrompt(SAME, { question: "지난번 질문", has_sensitive: true }, msgs);
  assert.equal(v.kind, "same");
  assert.equal(v.prevQuestion, "지난번 질문");
  assert.equal(v.prevClosing, null);
});

test("prompt_visit_purged_or_missing_prev_degrades_to_other", () => {
  // 동의 철회로 지워졌거나(question NULL) 행이 없으면(다른 회원·삭제) "지난번엔 ~" 을 말할 거리가 없다 → 다른 고민으로
  for (const prev of [null, { question: null, has_sensitive: false }, { question: "  ", has_sensitive: false }]) {
    const v = visitForPrompt(SAME, prev, msgs);
    assert.equal(v.kind, "other");
    assert.equal(v.sameMonth, false);
    assert.equal(v.prevQuestion, undefined);
    assert.equal(v.prevClosing, undefined);
    assert.equal(v.subjectIsSelf, true);
  }
});

test("prompt_visit_ignores_text_left_in_old_rows", () => {
  // dev 에 남은 옛 행(saju_data 에 글이 들어 있던 때) — 저장된 글은 쓰지 않는다
  const old = { ...SAME, prevQuestion: "옛 글", prevClosing: "옛 마무리" } as SajuTalkVisit;
  assert.equal(visitForPrompt(old, { question: null, has_sensitive: false }, []).prevQuestion, undefined);
  const first = visitForPrompt({ kind: "first", subjectIsSelf: false, sameMonth: false, prevQuestion: "옛 글" } as SajuTalkVisit, null, []);
  assert.deepEqual(first, { kind: "first", subjectIsSelf: false, sameMonth: false });
});

test("partner_same_concern_needs_same_partner", () => {
  // '그 사람이랑 나' — 상대가 바뀌면 지난 상담을 '지난번엔'으로 잇지 않는다(다른 고민으로)
  const prev: PrevSajuReading[] = [{ id: "a", emotion_tag: "saju_talk:partner", created_at: "2026-12-01T00:00:00Z", partner_profile_id: "pA" }];
  assert.equal(resolveSajuTalkVisit(prev, "partner", NOW, true, "pB").kind, "other");
  assert.equal(resolveSajuTalkVisit(prev, "partner", NOW, true, null).kind, "other");
  const same = resolveSajuTalkVisit(prev, "partner", NOW, true, "pA");
  assert.equal(same.kind, "same");
  assert.equal(same.prevReadingId, "a");
  // 상대 생일 모름끼리는 같은 상담으로 잇는다
  const unknown: PrevSajuReading[] = [{ id: "b", emotion_tag: "saju_talk:partner", created_at: "2026-12-01T00:00:00Z", partner_profile_id: null }];
  assert.equal(resolveSajuTalkVisit(unknown, "partner", NOW, true, null).kind, "same");
  // 다른 고민은 상대를 보지 않는다
  const love: PrevSajuReading[] = [{ id: "c", emotion_tag: "saju_talk:love", created_at: "2026-12-01T00:00:00Z" }];
  assert.equal(resolveSajuTalkVisit(love, "love", NOW, true, null).kind, "same");
});
