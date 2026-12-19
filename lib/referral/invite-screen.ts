// 초대 페이지가 어느 화면을 그릴지 — 순수 함수. 계약은 invite-screen.test.ts.
import type { InviteView } from "./referral.ts";

export type InviteScreen = "loading" | "self" | "invite" | "generic" | "member" | "joined" | "pending" | "done";

export function inviteScreen(view: InviteView | null, _consent: "unknown" | "pending" | "clear",
  /** 이 화면에 가입을 마치고 막 돌아왔는가(login=success&welcome=1) */
  justSignedUp = false,
): InviteScreen {
  if (!view) return "loading";
  if (view.viewer === "guest") return view.codeValid ? "invite" : "generic";
  if (view.viewer === "self") return "self";
  if (view.invited === "granted") return "done";
  if (view.invited === "pending") return "pending"; // 동의 화면 중이거나, 동의 뒤 다시 불러오기 전·지급 실패
  return justSignedUp ? "joined" : "member"; // 방금 가입했는데 초대 기록이 없으면 "이미 회원"이라 말하지 않는다
}
