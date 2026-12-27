// 집계 제외 목록과 어드민 권한은 다른 목록이다 — 지인을 집계에서 빼려고 /admin 권한까지 주지 않는다.
import { test } from "node:test";
import assert from "node:assert/strict";

const ADMIN = "aaaaaaaa-0000-4000-8000-000000000001";
const FRIEND = "bbbbbbbb-0000-4000-8000-000000000002";

// lib/admin.ts 는 읽힐 때 환경변수를 한 번 읽는다 — 먼저 넣고 불러온다.
process.env.ADMIN_USER_IDS = ADMIN;
process.env.ANALYTICS_EXCLUDE_USER_IDS = ` ${FRIEND.toUpperCase()} , ${ADMIN},`;
const load = () => import("./admin");

test("집계 제외 = 어드민 + 집계 전용 목록(공백·대문자 정리, 중복 없음)", async () => {
  const { adminExclusionArray, adminExclusionList } = await load();
  assert.deepEqual(adminExclusionArray(), [ADMIN, FRIEND]);
  assert.equal(adminExclusionList(), `(${ADMIN},${FRIEND})`);
});

test("집계 전용 목록에 있어도 어드민이 아니다", async () => {
  const { isAdminUserId, adminCount, assertAdmin, isAdminAuthorized } = await load();
  assert.equal(isAdminUserId(ADMIN), true);
  assert.equal(isAdminUserId(FRIEND), false);
  assert.equal(adminCount(), 1);
  assert.equal(await isAdminAuthorized(FRIEND), false);
  await assert.rejects(assertAdmin(FRIEND), /not_in_whitelist/);
});
