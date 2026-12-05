import { test } from "node:test";
import assert from "node:assert/strict";
import { buildReport } from "./weekly-report.ts";

test("검색 표, 실패한 매체 표시, 빈 매체는 연결 안 됨", () => {
  const md = buildReport({
    week: "2026-12-07",
    sources: {
      gsc: [
        { query: "재회 타로", page: "https://x/guide/q/a", clicks: 3, impressions: 40, ctr: 0.075, position: 8.2 },
        { query: "연인 카드", page: "https://x/guide/tarot-cards/the-lovers", clicks: 1, impressions: 12, ctr: 0.08, position: 11 },
      ],
    },
    errors: { instagram: "만료" },
  });
  assert.ok(md.includes("## 검색"));
  assert.ok(md.includes("| 재회 타로 |"));
  assert.ok(md.includes("인스타: 만료"));
  assert.match(md, /## 유튜브 쇼츠\n+연결 안 됨/);
});

test("모든 매체가 비어도 리포트는 나온다", () => {
  assert.doesNotThrow(() => buildReport({ week: "2026-12-07", sources: {}, errors: {} }));
});
