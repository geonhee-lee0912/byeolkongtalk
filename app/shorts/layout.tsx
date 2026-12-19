// 메타데이터 전용 레이아웃 — 렌더 결과는 children 그대로. 쇼츠·릴스 프로필 링크 착지라 색인하지 않는다.
import { noindexMetadata } from "@/lib/seo/metadata";

export const metadata = noindexMetadata({
  title: "쇼츠에서 오셨나요?",
  description: "쇼츠·릴스에서 본 영상, 여기서 직접 볼 수 있어.",
});

export default function ShortsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
