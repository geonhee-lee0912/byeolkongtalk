// 렌더 결과는 children 그대로. 메타데이터는 page.tsx 가 낸다 — 연도별 판(`?year=`)을 골라야 해서
// searchParams 를 받는 페이지 쪽에 있어야 한다(레이아웃은 searchParams 를 못 받는다).
export default function FortuneTypeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
