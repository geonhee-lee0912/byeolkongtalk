import { test } from "node:test";
import assert from "node:assert/strict";
import { rechargePlan, timingCopy } from "./timing-ui.ts";

test("timing_recharge_has_no_pending_upsell", () => {
  assert.equal(rechargePlan("timing", "r1").pendingUpsell, undefined);
  assert.deepEqual(rechargePlan("extend", "r1").pendingUpsell, { readingId: "r1", type: "extend" });
});
test("copy_varies_by_depth", () => {
  assert.match(timingCopy("light").buy, /올해·내년 흐름/);
  assert.match(timingCopy("timing").buy, /12달/);
  assert.match(timingCopy("timing").done, /12달/);
});
