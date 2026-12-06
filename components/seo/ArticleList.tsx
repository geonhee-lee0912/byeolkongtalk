import Link from "next/link";
import type { ArticleItem, Tone } from "@/lib/seo/article-view";

/** 분류 칩 — 묶음별 채운 색(운영자 12-06). 글자 대비는 app/globals.css 의 tone 토큰 주석 참고 */
const CHIP: Record<Tone, string> = {
  love: "bg-tone-love text-tone-love-text",
  money: "bg-gold-wash text-tone-money-text",
  mind: "bg-tone-mind text-tone-mind-text",
  spread: "bg-lilac-soft text-eye-purple",
  special: "bg-tone-special text-tone-special-text",
};

/** 글 목록 판 — 흰 판 하나에 줄을 나눠 담는다. 그림 없이 분류 칩·올린 날(오른쪽)·제목·손님 질문 한 줄(좁으면 말줄임). 첫 화면·방·글 끝·게시판 공용 */
export default function ArticleList({ items }: { items: ArticleItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="bg-white rounded-2xl shadow-card divide-y divide-lilac-mid/25 px-4">
      {items.map((it) => (
        <li key={it.href}>
          <Link href={it.href} className="block py-3.5">
            <span className="flex items-center justify-between gap-2">
              <span className={`inline-block rounded-full px-2 py-0.5 text-11 font-bold ${CHIP[it.tone]}`}>{it.badge}</span>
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
