import Image from "next/image";
import Link from "next/link";
import type { ArticleItem } from "@/lib/seo/article-view";
import SpreadBacks from "./SpreadBacks";

/** 글 목록 판 — 흰 판 하나에 줄을 나눠 담는다(썸네일·알약·제목·손님 질문 한 줄). 첫 화면·방·글 끝 공용 */
export default function ArticleList({ items }: { items: ArticleItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="bg-white rounded-2xl shadow-card divide-y divide-lilac-mid/25 px-3.5">
      {items.map((it) => (
        <li key={it.href}>
          <Link href={it.href} className="flex gap-3 py-3">
            <span className="relative flex w-[72px] h-[72px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-lilac-soft">
              {it.fanCount ? (
                <SpreadBacks count={Math.min(it.fanCount, 5)} />
              ) : (
                it.thumb && (
                  // 장식 그림 — 제목이 정보를 전한다
                  <Image
                    src={it.thumb.src}
                    alt=""
                    fill
                    sizes="72px"
                    className={it.thumb.wide ? "object-cover" : "object-contain p-1"}
                  />
                )
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="inline-block rounded-full bg-lilac-soft px-2 py-0.5 text-11 font-bold text-accent">{it.badge}</span>
              <span className="mt-1 block text-14 font-bold text-eye-purple leading-snug break-keep">{it.title}</span>
              <span className="mt-0.5 block truncate text-12 text-text-light">{it.preview}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
