// 초대 페이지가 어느 화면을 그릴지 — 순수 함수. 계약은 invite-screen.test.ts.
import type { InviteView } from "./referral.ts";

export type InviteScreen = "loading" | "invite" | "generic" | "member" | "pending" | "done";

export function inviteScreen(view: InviteView | null, _consent: "unknown" | "pending" | "clear"): InviteScreen {
  if (!view) return "loading";
  if (view.viewer === "guest") return view.codeValid ? "invite" : "generic";
  if (view.invited === "granted") return "done";
  if (view.invited === "pending") return "pending"; // 동의 화면 중이거나, 동의 뒤 다시 불러오기 전·지급 실패
  return "member";
}
