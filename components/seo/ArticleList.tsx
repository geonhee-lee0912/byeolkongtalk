import Link from "next/link";
import { TONE_TEXT, type ArticleItem } from "@/lib/seo/article-view";

/** 글 목록 판 — 흰 판 하나에 줄을 나눠 담는다. 그림 없이 분류 칩·올린 날(오른쪽)·제목·손님 질문 한 줄(좁으면 말줄임). 첫 화면·방·글 끝·게시판 공용 */
export default function ArticleList({ items }: { items: ArticleItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="bg-white rounded-2xl shadow-card divide-y divide-lilac-mid/25 px-4">
      {items.map((it) => (
        <li key={it.href}>
          <Link href={it.href} className="block py-3.5">
            <span className="flex items-center justify-between gap-2">
              {/* 분류 — 글 머리와 같은 점 + 색 글자(운영자 12-06) */}
              <span className={`inline-flex items-center gap-1.5 text-11 font-bold ${TONE_TEXT[it.tone]}`}>
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
                {it.room}
              </span>
              {it.date && <time dateTime={it.date} className="shrink-0 text-11 text-text-light">{it.date.replaceAll("-", ".")}</time>}
            </span>
            <span className="mt-1 block text-15 font-bold text-eye-purple leading-snug break-keep">{it.title}</span>
            <span className="mt-1 block truncate text-13 text-text-light">{it.preview}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
