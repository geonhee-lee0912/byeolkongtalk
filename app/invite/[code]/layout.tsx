import type { Metadata } from "next";
import { INVITE_OG_ALT, INVITE_OG_PATH, INVITE_TOTAL_STARS } from "@/lib/referral/invite-og";

// 초대 링크는 개인 링크 — 색인 금지(noindex). og:image 는 초대 전용 그림(app/api/og/invite, 운영자 12-19 시안 A).
// ⚠️ openGraph·twitter 는 객체째 교체라 siteName·locale·type·image 를 다시 쓴다(AGENTS 코딩 규칙).
const TITLE = "친구가 별콩톡에 초대했어요";
const DESC = `지금 가입하면 별 ${INVITE_TOTAL_STARS}개를 받아요`;
const OG_IMAGE = { url: INVITE_OG_PATH, width: 1200, height: 630, type: "image/png", alt: INVITE_OG_ALT } as const;

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: TITLE,
  description: DESC,
  openGraph: {
    title: TITLE,
    description: DESC,
    siteName: "별콩톡",
    locale: "ko_KR",
    type: "website",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESC,
    images: [OG_IMAGE],
  },
};

export default function InviteLayout({ children }: { children: React.ReactNode }) {
  return children;
}
