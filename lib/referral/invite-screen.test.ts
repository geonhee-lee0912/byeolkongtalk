import { test } from "node:test";
import assert from "node:assert/strict";
import { inviteScreen } from "./invite-screen.ts";

test("화면 고르기", () => {
  assert.equal(inviteScreen(null, "unknown"), "loading");
  assert.equal(inviteScreen({ codeValid: false, viewer: "guest", invited: "none" }, "unknown"), "generic");
  assert.equal(inviteScreen({ codeValid: true, viewer: "guest", invited: "none" }, "unknown"), "invite");
  assert.equal(inviteScreen({ codeValid: true, viewer: "member", invited: "none" }, "clear"), "member");
  assert.equal(inviteScreen({ codeValid: true, viewer: "member", invited: "pending" }, "pending"), "pending");
  assert.equal(inviteScreen({ codeValid: true, viewer: "member", invited: "pending" }, "clear"), "pending"); // 동의 뒤 다시 불러오기 전·지급 실패
  assert.equal(inviteScreen({ codeValid: true, viewer: "member", invited: "granted" }, "clear"), "done");
  assert.equal(inviteScreen({ codeValid: false, viewer: "member", invited: "none" }, "clear"), "member");
});

test("방금 가입했는데 초대 기록이 없으면 joined, 플래그 없으면 member 그대로", () => {
  const v = { codeValid: true, viewer: "member", invited: "none" } as const;
  assert.equal(inviteScreen(v, "clear", true), "joined");
  assert.equal(inviteScreen(v, "clear", false), "member");
  assert.equal(inviteScreen(v, "clear"), "member");
  assert.equal(inviteScreen({ ...v, invited: "granted" }, "clear", true), "done");
  assert.equal(inviteScreen({ ...v, invited: "pending" }, "clear", true), "pending");
  assert.equal(inviteScreen({ codeValid: true, viewer: "guest", invited: "none" }, "clear", true), "invite");
  assert.equal(inviteScreen({ codeValid: true, viewer: "self", invited: "none" }, "clear"), "self");
});
