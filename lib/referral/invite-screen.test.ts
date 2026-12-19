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
