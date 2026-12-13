// 메타데이터 전용 레이아웃 — 렌더 결과는 children 그대로.
import { noindexMetadata } from "@/lib/seo/metadata";

export const metadata = noindexMetadata({
  title: "사주 풀이 고르기",
  description: "누구 사주로, 얼마나 깊이 볼지 골라줘.",
});

export default function SajuPickLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
