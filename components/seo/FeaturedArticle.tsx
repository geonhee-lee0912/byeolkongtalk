import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/common/Icon";
import type { ArticleItem } from "@/lib/seo/article-view";

/** 첫 화면 '지금 많이 찾는' 한 장 — 밤 카드(운영자 12-06 '다크로', 묶음 9 '밝은 읽을거리엔 밤 카드 없음'의 유일한 예외). 말풍선은 뺐다 */
export default function FeaturedArticle({ item }: { item: ArticleItem }) {
  return (
    <Link href={item.href} className="card-night relative block min-h-[152px] overflow-hidden">
      {item.thumb && (
        <span className="absolute right-3 bottom-2 h-[116px] w-[116px]" aria-hidden>
          <Image src={item.thumb.src} alt="" fill sizes="116px" className="object-contain" />
        </span>
      )}
      <Icon name="sparkle" size={14} className="absolute right-[120px] top-4 text-gold" />
      <Icon name="sparkle" size={10} className="absolute right-6 top-9 text-gold" />
      {/* 특집 이름 — 목록·글 머리와 같은 점 + 글자(운영자 12-06), 밤 카드라 금색 */}
      <span className="relative inline-flex items-center gap-1.5 text-12 font-bold text-gold">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
        {item.badge}
      </span>
      <span className="relative mt-3 block w-[60%] font-display text-17 text-white leading-snug break-keep">{item.title}</span>
      <span className="relative mt-2 inline-flex items-center text-12 font-bold text-lilac">
        읽어 보기 <Icon name="chev_r" size={14} />
      </span>
    </Link>
  );
}
