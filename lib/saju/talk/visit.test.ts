import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveSajuTalkVisit, type PrevSajuReading } from "./visit.ts";

const NOW = new Date("2026-12-13T03:00:00Z");
const r = (id: string, tag: string | null, q: string, at: string): PrevSajuReading => ({
  id,
  emotion_tag: tag,
  question: q,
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
  assert.equal(v.prevQuestion, "그 사람 마음");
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
  assert.equal(v.prevQuestion, "연애 질문");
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
