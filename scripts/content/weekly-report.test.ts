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

// 공개 저장소 — 지인 제외 목록(회원번호 앞자리)은 파일에 적지 않고 env 로 받는다(리뷰 P1, 12-06)
test("landings.sql 에는 회원번호 앞자리를 적지 않고, 제외 목록은 env 로 끼운다", async () => {
  const { readFileSync } = await import("node:fs");
  const { buildLandingsSql } = await import("./weekly-report.ts");
  const raw = readFileSync(new URL("./landings.sql", import.meta.url), "utf8");
  assert.doesNotMatch(raw, /'[0-9a-f]{8}'/);
  const sql = buildLandingsSql(raw, { CONTENT_EXCLUDED_USER_PREFIXES: "aaaaaaaa, bbbbbbbb" });
  assert.match(sql, /'aaaaaaaa','bbbbbbbb'/);
  assert.doesNotMatch(sql, /\/\*EXCLUDED_USER_PREFIXES\*\//);
  assert.throws(() => buildLandingsSql(raw, {}), /CONTENT_EXCLUDED_USER_PREFIXES/);
  assert.throws(() => buildLandingsSql(raw, { CONTENT_EXCLUDED_USER_PREFIXES: "abc'; drop" }), /CONTENT_EXCLUDED_USER_PREFIXES/);
});

// 첫 방문은 전체 이력에서 고른 뒤 기간을 거른다 — 지난주 재방문을 '처음 온 사람'으로 세지 않게(리뷰 P2, 12-06)
test("landings.sql: 기간 조건은 첫 방문을 고른 다음에 건다", async () => {
  const { readFileSync } = await import("node:fs");
  const raw = readFileSync(new URL("./landings.sql", import.meta.url), "utf8");
  const firstView = raw.slice(raw.indexOf("distinct on"), raw.indexOf("order by anon_id, created_at"));
  assert.doesNotMatch(firstView, /interval '7 days'/);
  assert.match(raw.slice(raw.indexOf("order by anon_id, created_at")), /interval '7 days'/);
});

// 12-07 운영자: 어디서 빠졌는지 — 인스타는 3초 넘김, 유튜브는 구간별 이탈
test("인스타 3초 넘김·쇼츠 이탈 표", () => {
  const md = buildReport({
    week: "2026-12-14",
    sources: {
      instagram: [{ id: "1", permalink: "p1", timestamp: "2026-12-09T10:00:00+0000", caption: "", metrics: { reach: 10, reels_skip_rate: 42.5 } }],
      youtube: [
        {
          videoId: "v1", views: 100, engagedViews: 80, minutesWatched: 30, avgViewDurationSec: 12, avgViewPct: 40, likes: 5, shares: 1,
          durationSec: 30,
          retention: { at3sPct: 91, midPct: 55, endPct: 40, biggestDrop: { fromSec: 7.5, toSec: 9, dropPct: 12 }, relative: 0.62 },
        },
        { videoId: "v2", views: 3, engagedViews: 1, minutesWatched: 0, avgViewDurationSec: 5, avgViewPct: 20, likes: 0, shares: 0, retentionError: "HTTP 400" },
      ],
    },
    errors: {},
  });
  assert.match(md, /3초 넘김/);
  assert.match(md, /\| 42\.5 \|/);
  assert.match(md, /## 쇼츠 이탈/);
  assert.match(md, /\| v1 \| 30 \| 91% \| 55% \| 40% \| 7\.5~9초 \(-12%p\) \| 0\.62 \|/);
  assert.match(md, /\| v2 \| .*HTTP 400/);
});

// 쇼츠 안내 페이지 칸별 표(설계 2026-12-19-쇼츠-시리즈-안내페이지 §6) — 지인 제외 목록은 env 로만, 꼬리표 없이 온 사람도 센다
test("shorts-tiles.sql 은 앞자리를 적지 않고 자리표시를 쓴다", async () => {
  const { readFileSync } = await import("node:fs");
  const { buildLandingsSql } = await import("./weekly-report.ts");
  const raw = readFileSync(new URL("./shorts-tiles.sql", import.meta.url), "utf8");
  assert.doesNotMatch(raw, /'[0-9a-f]{8}'/);
  assert.match(raw, /\/\*EXCLUDED_USER_PREFIXES\*\//);
  assert.match(buildLandingsSql(raw, { CONTENT_EXCLUDED_USER_PREFIXES: "aaaaaaaa" }), /'aaaaaaaa'/);
});

test("shorts-tiles.sql 은 utm 으로 거르지 않는다", async () => {
  const { readFileSync } = await import("node:fs");
  const raw = readFileSync(new URL("./shorts-tiles.sql", import.meta.url), "utf8");
  assert.doesNotMatch(raw, /utm_source/);
  assert.match(raw, /shorts_tile_clicked/);
});

test("쇼츠 안내 칸 표", () => {
  const md = buildReport({
    week: "2026-12-21",
    sources: {
      shorts: [
        { category: "(본 사람)", people: 5, new_visitors: 3, logged_in: 1, read_after: 1 },
        { category: "fact_bomb", people: 2, new_visitors: 1, logged_in: 1, read_after: 0 },
      ],
    },
    errors: {},
  });
  assert.match(md, /## 쇼츠 안내 페이지/);
  assert.match(md, /\| fact_bomb \| 2 \| 1 \| 1 \| 0 \|/);
});

// 최종 리뷰: '처음 온 사람'은 전체 이력 첫 방문이 /shorts 이면서 그 첫 방문이 이번 주여야 한다(landings.sql 과 같은 뜻)
test("shorts-tiles.sql: 처음 온 사람은 첫 방문이 이번 주인 사람만", async () => {
  const { readFileSync } = await import("node:fs");
  const raw = readFileSync(new URL("./shorts-tiles.sql", import.meta.url), "utf8");
  const isNew = raw.slice(raw.indexOf("marked as"), raw.indexOf("as is_new") + 9);
  assert.match(isNew, /'\/shorts'/);
  assert.match(isNew, /since/);
});
