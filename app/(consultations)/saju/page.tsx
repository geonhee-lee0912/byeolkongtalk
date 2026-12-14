import { redirect } from "next/navigation";

// 사주 상담 첫 화면 — 옛 사주 상담은 종료(운영자 11-22), 사주톡은 첫 탭(고민 상담)에서 칸을 눌러 들어온다.
// 옛 링크·북마크 하위호환용 리다이렉트.
export default function SajuEntryRedirect() {
  redirect("/");
}
