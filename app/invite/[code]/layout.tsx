import type { Metadata } from "next";
import { OG_IMAGE } from "@/lib/seo/metadata";

// 초대 링크는 개인 링크 — 색인 금지(noindex). og:image 는 공용 전체 스펙(OG_IMAGE).
// ⚠️ openGraph·twitter 는 객체째 교체라 siteName·locale·type·image 를 다시 쓴다(AGENTS 코딩 규칙).
const TITLE = "친구가 별콩톡에 초대했어요";
const DESC = "지금 가입하면 별을 받아요";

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
