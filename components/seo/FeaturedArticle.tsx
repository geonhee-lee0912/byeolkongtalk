import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/common/Icon";
import type { ArticleItem } from "@/lib/seo/article-view";

/** 첫 화면 '지금 많이 찾는' 한 장 — 연보라 판(밝은 읽을거리라 밤 카드 대신, 묶음 9 규칙) */
export default function FeaturedArticle({ item }: { item: ArticleItem }) {
  return (
    <Link href={item.href} className="relative block min-h-[184px] overflow-hidden rounded-2xl bg-lilac-soft p-4">
      {item.thumb && (
        <span className="absolute -right-2 -bottom-2 h-[136px] w-[136px]" aria-hidden>
          <Image src={item.thumb.src} alt="" fill sizes="136px" className="object-contain" />
        </span>
      )}
      <Icon name="sparkle" size={14} className="absolute right-[120px] top-4 text-accent" />
      <Icon name="sparkle" size={10} className="absolute right-6 top-9 text-accent" />
      <span className="relative inline-block rounded-full bg-accent px-2.5 py-0.5 text-11 font-bold text-white">{item.badge}</span>
      <span className="relative mt-3 block w-[64%] rounded-2xl rounded-bl-sm bg-white px-3 py-2 text-13 text-eye-purple leading-snug break-keep">
        “{item.preview}”
      </span>
      <span className="relative mt-3 block w-[64%] font-display text-17 text-eye-purple leading-snug break-keep">{item.title}</span>
      <span className="relative mt-2 inline-flex items-center text-12 font-bold text-accent">
        읽어 보기 <Icon name="chev_r" size={14} />
      </span>
    </Link>
  );
}
