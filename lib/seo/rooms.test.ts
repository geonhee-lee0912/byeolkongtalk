import { test } from "node:test";
import assert from "node:assert/strict";
import { MINOR_ROOMS, ROOM_ORDER, roomConsultTag, roomHashtag, roomIcon, roomSlugs, roomSpreads } from "./rooms.ts";
import { SLUG_TO_TAG } from "./tags.ts";
import { fortuneLinksForTag } from "./cross-links.ts";

test("방 = 상담 태그 10개 + 금전운, 순서·칩 목록이 방을 빠짐없이 한 번씩 덮는다", () => {
  const all = roomSlugs();
  assert.deepEqual(all.slice(0, 10), Object.keys(SLUG_TO_TAG));
  assert.ok(all.includes("money"));
  assert.deepEqual([...ROOM_ORDER, ...MINOR_ROOMS].sort(), [...all].sort());
  assert.deepEqual(ROOM_ORDER.slice(0, 3), ["reunion", "new-love", "relationship-cooling"]);
  assert.deepEqual(MINOR_ROOMS, ["choice", "work-people", "free-talk"]);
});

test("상담 태그 방은 그 태그로, 금전운은 털어놓기 상담으로 잇는다", () => {
  assert.equal(roomConsultTag("reunion"), "재회할 수 있을까");
  assert.equal(roomConsultTag("money"), "그냥 별콩이한테 털어놓고 싶어");
  assert.equal(roomConsultTag("nope"), undefined);
});

test("금전운 방: 공용 배열·재물 아이콘·재물 사주", () => {
  assert.deepEqual(roomSpreads("money"), ["one_card", "two_card", "three_card"]);
  assert.equal(roomIcon("money"), "/icons/fortune/wealth_year.webp");
  assert.equal(roomHashtag("money"), "금전운");
  assert.equal(roomHashtag("reunion"), "재회");
  assert.deepEqual(fortuneLinksForTag("money").map((l) => l.href), ["/fortune/wealth_year", "/fortune/wealth_vessel"]);
  assert.ok(roomSpreads("reunion").includes("reunion_5"));
  assert.match(roomIcon("reunion") ?? "", /^\/icons\/tag\//);
});
