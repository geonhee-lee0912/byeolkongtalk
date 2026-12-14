import { test } from "node:test";
import assert from "node:assert/strict";
import { matches } from "./reading-dedupe.ts";

const row = (partner: string | null | undefined) => ({
  id: "r1",
  stars_spent: 15,
  consultation_type: "saju",
  emotion_tag: "saju_talk:partner",
  question: "q",
  spread_type: null,
  saju_product: "talk_light",
  profile_id: "me",
  drawn_cards: null,
  partner_profile_id: partner,
});
const sig = { consultationType: "saju", question: "q", profileId: "me" };

test("같은 상대면 중복 · 다른 상대면 중복 아님", () => {
  assert.equal(matches(row("p1"), { ...sig, partnerProfileId: "p1" }), true);
  assert.equal(matches(row("p1"), { ...sig, partnerProfileId: "p2" }), false);
});

test("상대 모름(null)과 고른 상대를 가른다", () => {
  assert.equal(matches(row(null), { ...sig, partnerProfileId: "p1" }), false);
  assert.equal(matches(row("p1"), { ...sig, partnerProfileId: null }), false);
  assert.equal(matches(row(undefined), { ...sig, partnerProfileId: null }), true);
});

test("partnerProfileId 를 안 주면 비교하지 않는다(다른 호출자 그대로)", () => {
  assert.equal(matches(row("p1"), sig), true);
});
