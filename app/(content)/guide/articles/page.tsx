import { contentMetadata } from "@/lib/seo/metadata";
import { QUESTIONS } from "@/lib/seo/questions";
import { boardArticles } from "@/lib/seo/article-view";
import ArticleBoard from "@/components/seo/ArticleBoard";
import Crumbs from "@/components/seo/Crumbs";

export const metadata = contentMetadata({
  title: "별콩이의 타로 글 모음 — 고민별 타로 보는 법 전체",
  description: "재회·연애운·짝사랑부터 진로·돈 고민까지, 별콩이가 쓴 타로 글을 한곳에 모았어. 분류로 골라 읽고, 궁금하면 별콩이한테 바로 물어봐.",
  path: "/guide/articles",
});

// 전체 글 게시판(운영자 12-06) — 첫 화면은 최신 5편, 나머지는 여기서
export default function ArticlesIndex() {
  const items = boardArticles(QUESTIONS);
  return (
    <div>
      {/* 돌아가는 길 — 다른 가이드 화면과 같은 경로 표시(운영자 12-06) */}
      <Crumbs items={[{ href: "/guide", label: "별콩이의 타로 보는 법" }]} current="타로 글 모음" />
      <h1 className="font-display text-22 text-eye-purple">타로 글 모음</h1>
      <p className="text-13 text-text-light mt-1.5 mb-4 leading-relaxed break-keep">
        별콩이가 쓴 글을 새 글부터 모아 뒀어. 고민으로 골라 읽어 봐.
      </p>
      <ArticleBoard items={items} />
    </div>
  );
}
