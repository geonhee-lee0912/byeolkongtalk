// 초대 전용 공유 그림 — 카톡 보내기 카드(InviteShareButtons)와 초대 페이지 메타데이터(og·twitter)가 같은 주소를 쓴다.
// 그림은 app/api/og/invite/route.tsx. 설계 docs/superpowers/specs/2026-12-19-친구-초대-화면-다듬기-design.md 6번
import { REFERRAL_INVITEE_STARS, WELCOME_BONUS_STARS } from "../constants.ts";

export const INVITE_OG_PATH = "/api/og/invite";

/** 초대로 가입한 친구가 받는 별 합계(웰컴 + 초대 선물) */
export const INVITE_TOTAL_STARS = WELCOME_BONUS_STARS + REFERRAL_INVITEE_STARS;

export const INVITE_OG_ALT = `친구가 보낸 별 ${INVITE_TOTAL_STARS}개 선물 — 별콩톡`;
