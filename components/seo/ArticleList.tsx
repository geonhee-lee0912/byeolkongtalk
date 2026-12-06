import Link from "next/link";
import type { ArticleItem } from "@/lib/seo/article-view";

/** 글 목록 판 — 흰 판 하나에 줄을 나눠 담는다. 그림 없이 분류(보라 글자)·제목·손님 질문을 자르지 않고(운영자 12-06). 첫 화면·방·글 끝 공용 */
export default function ArticleList({ items }: { items: ArticleItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="bg-white rounded-2xl shadow-card divide-y divide-lilac-mid/25 px-4">
      {items.map((it) => (
        <li key={it.href}>
          <Link href={it.href} className="block py-3.5">
            <span className="flex items-center gap-2">
              <span className="inline-block rounded-full border border-lilac-mid bg-white px-2 py-0.5 text-11 font-bold text-accent">{it.badge}</span>
              {it.date && <time dateTime={it.date} className="text-11 text-text-light">{it.date.replaceAll("-", ".")}</time>}
            </span>
            <span className="mt-1 block text-15 font-bold text-eye-purple leading-snug break-keep">{it.title}</span>
            <span className="mt-1 block text-13 text-text-light leading-relaxed break-keep">{it.preview}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
