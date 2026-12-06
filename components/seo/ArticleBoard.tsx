"use client";

import { useState } from "react";
import { TONE_LABEL, type ArticleItem, type Tone } from "@/lib/seo/article-view";
import ArticleList from "./ArticleList";

const PAGE_SIZE = 30;

/** 전체 글 게시판 — 분류 묶음으로 거르고, 30편씩 '더 보기'. 글이 적을 땐 거르기 줄을 숨긴다 */
export default function ArticleBoard({ items }: { items: ArticleItem[] }) {
  const [tone, setTone] = useState<Tone | null>(null);
  const [shown, setShown] = useState(PAGE_SIZE);
  const tones = (Object.keys(TONE_LABEL) as (keyof typeof TONE_LABEL)[]).filter((t) => items.some((i) => i.tone === t));
  const filtered = tone ? items.filter((i) => i.tone === tone) : items;

  const pick = (t: Tone | null) => {
    setTone(t);
    setShown(PAGE_SIZE);
  };
  const chip = (on: boolean) =>
    `shrink-0 rounded-full px-3 py-1.5 text-13 font-bold ${on ? "bg-accent text-white" : "bg-white text-eye-purple shadow-card"}`;

  return (
    <>
      {tones.length > 1 && (
        <div className="mb-3 flex gap-2 overflow-x-auto scrollbar-hide pb-1 pointer-fine:flex-wrap" role="group" aria-label="분류로 거르기">
          <button type="button" className={chip(tone === null)} aria-pressed={tone === null} onClick={() => pick(null)}>
            전체
          </button>
          {tones.map((t) => (
            <button key={t} type="button" className={chip(tone === t)} aria-pressed={tone === t} onClick={() => pick(t)}>
              {TONE_LABEL[t]}
            </button>
          ))}
        </div>
      )}
      <ArticleList items={filtered.slice(0, shown)} />
      {filtered.length > shown && (
        <button type="button" className="btn btn-secondary btn-md mt-3 w-full" onClick={() => setShown((n) => n + PAGE_SIZE)}>
          더 보기
        </button>
      )}
    </>
  );
}
