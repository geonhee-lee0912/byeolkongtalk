import { test } from "node:test";
import assert from "node:assert/strict";
import { calcSaju } from "../calc.ts";
import { buildTalkMaterial } from "./material.ts";
import { readingMaterial } from "./reading-material.ts";

const saju = calcSaju({ year: 1990, month: 5, day: 15, hour: 14, minute: 0, gender: "female" });
const talkData = { ...saju, talk: { concern: "love", depth: "timing", birthYear: 1990, visit: { kind: "first" } } };
const CREATED = "2026-12-13T03:00:00Z";

test("non_talk_reading_is_null", () => {
  assert.equal(
    readingMaterial({ saju_data: talkData, saju_product: "nature", created_at: CREATED, clarifier_count: 0 }),
    null,
  );
  assert.equal(
    readingMaterial({ saju_data: saju, saju_product: "talk_light", created_at: CREATED, clarifier_count: 0 }),
    null,
  );
});

test("talk_reading_matches_direct_build", () => {
  const got = readingMaterial({ saju_data: talkData, saju_product: "talk_timing", created_at: CREATED, clarifier_count: 0 });
  const want = buildTalkMaterial({
    saju, partner: null, concern: "love", depth: "timing", timingExtra: false,
    base: new Date(CREATED), birthYear: 1990, daeun: null,
  });
  assert.deepEqual(got?.pillarKeys, want.pillarKeys);
});
