"use client";

import { useState } from "react";
import type { ArticleItem } from "@/lib/seo/article-view";
import ArticleList from "./ArticleList";

const PAGE_SIZE = 30;

/** 전체 글 게시판 — 고민(방 이름)으로 거르고, 30편씩 '더 보기'. 고민이 하나뿐이면 거르기 줄을 숨긴다 */
export default function ArticleBoard({ items }: { items: ArticleItem[] }) {
  const [room, setRoom] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE_SIZE);
  const rooms = [...new Set(items.map((i) => i.room))];
  const filtered = room ? items.filter((i) => i.room === room) : items;

  const pick = (r: string | null) => {
    setRoom(r);
    setShown(PAGE_SIZE);
  };
  const chip = (on: boolean) =>
    `shrink-0 rounded-full px-3 py-1.5 text-13 font-bold ${on ? "bg-accent text-white" : "bg-white text-eye-purple shadow-card"}`;

  return (
    <>
      {rooms.length > 1 && (
        <div className="mb-3 flex gap-2 overflow-x-auto scrollbar-hide pb-1 pointer-fine:flex-wrap" role="group" aria-label="고민으로 거르기">
          <button type="button" className={chip(room === null)} aria-pressed={room === null} onClick={() => pick(null)}>
            전체
          </button>
          {rooms.map((r) => (
            <button key={r} type="button" className={chip(room === r)} aria-pressed={room === r} onClick={() => pick(r)}>
              {r}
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
