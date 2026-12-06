import Link from "next/link";
import Icon from "@/components/common/Icon";

/** 가이드 경로 표시 — 글·배열법·카드 뜻·고민 방 공용. 끝(지금 페이지)은 굵게(운영자 12-06) */
export default function Crumbs({ items, current }: { items: { href: string; label: string }[]; current: string }) {
  return (
    <nav aria-label="경로" className="mb-3 flex min-w-0 items-center text-11 text-text-light">
      {items.map((c) => (
        <span key={c.href} className="flex shrink-0 items-center">
          <Link href={c.href} className="hover:text-eye-purple">
            {c.label}
          </Link>
          <Icon name="chev_r" size={16} className="mx-0.5 shrink-0" />
        </span>
      ))}
      <span aria-current="page" className="min-w-0 truncate font-bold text-eye-purple">
        {current}
      </span>
    </nav>
  );
}
