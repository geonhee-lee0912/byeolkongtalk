import test from "node:test";
import assert from "node:assert/strict";
import { parsePillarBubbles, stripPillarMarkers } from "./pillar-marker.ts";
import type { PillarKey } from "./material.ts";

const ALL: PillarKey[] = ["year", "month", "day", "partner_day", "luck_year", "luck_daeun"];

test("pillar_marker_attaches_to_next_bubble", () => {
  const b = parsePillarBubbles("앞\n\n[PILLAR:day]\n배우자 자리 얘기", ALL);
  assert.equal(b.length, 2);
  assert.equal(b[0].pillar, null);
  assert.equal(b[1].pillar, "day");
  assert.equal(b[1].text, "배우자 자리 얘기");
  assert.ok(!b[1].text.includes("[PILLAR"));
});

test("unknown_pillar_dropped", () => {
  const b = parsePillarBubbles("[PILLAR:foo]\n내용", ALL);
  assert.deepEqual(b, [{ text: "내용", pillar: null }]);
});

test("disallowed_pillar_dropped", () => {
  const b = parsePillarBubbles("[PILLAR:hour]\n시주 얘기", ALL);
  assert.deepEqual(b, [{ text: "시주 얘기", pillar: null }]);
});

test("pillar_applies_to_first_bubble_only", () => {
  const b = parsePillarBubbles("[PILLAR:year]\n하나\n\n둘", ALL);
  assert.equal(b[0].pillar, "year");
  assert.equal(b[1].pillar, null);
});

test("trailing_partial_marker_hidden", () => {
  const b = parsePillarBubbles("안녕\n\n[PILLAR:da", ALL);
  assert.deepEqual(b, [{ text: "안녕", pillar: null }]);
});

test("strip_pillar_markers", () => {
  assert.equal(stripPillarMarkers("a [PILLAR:day] b [PILLAR:zzz]"), "a  b ");
});

test("uppercase_marker_not_leaked", () => {
  const b = parsePillarBubbles("[PILLAR:Day]\n배우자 자리", ALL);
  assert.deepEqual(b, [{ text: "배우자 자리", pillar: "day" }]);
});
