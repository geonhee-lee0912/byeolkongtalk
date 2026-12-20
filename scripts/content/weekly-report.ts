// 지난주 콘텐츠 성과 한 장 — 매체마다 따로 부르고, 실패한 매체는 그 줄만 표시한다.
// 실행: <env 올린 셸> node --import tsx scripts/content/weekly-report.ts  → content-assets/reports/<주>.md
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import type { SearchRow } from "./sources/search-console.ts";
import type { ReelStat } from "./sources/instagram.ts";
import type { RetentionPoint, RetentionSummary, ShortStat } from "./sources/youtube.ts";
import { readEnv } from "./creds.ts";

type Landing = { source: string; landing: string; people: number; logged_in: number; read_after: number };
/** 쇼츠 안내 페이지 칸 한 줄 — category 가 "(본 사람)" 이면 /shorts 를 본 사람 전체 */
type ShortsTileRow = { category: string; people: number; new_visitors: number; logged_in: number; read_after: number };
/** 쇼츠 한 줄 + 시청 지속 요약(못 받으면 retentionError) */
export type ShortRow = ShortStat & { durationSec?: number; retention?: RetentionSummary | null; retentionError?: string };
type Key = "gsc" | "instagram" | "youtube" | "landings" | "shorts";
export type ReportInput = { week: string; sources: Partial<Record<Key, unknown>>; errors: Partial<Record<Key, string>> };

const LABEL: Record<Key, string> = { gsc: "서치콘솔", instagram: "인스타", youtube: "유튜브", landings: "우리 DB", shorts: "우리 DB" };

function section(title: string, key: Key, input: ReportInput, body: (data: unknown) => string): string {
  const err = input.errors[key];
  const data = input.sources[key];
  const content = err ? `${LABEL[key]}: ${err}` : data === undefined ? "연결 안 됨" : body(data);
  return `## ${title}\n\n${content}\n`;
}

const cell = (s: string | number) => String(s).replace(/\|/g, "/");
const table = (head: string[], rows: (string | number)[][]) =>
  rows.length === 0
    ? "(없음)"
    : [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n");

export function buildReport(input: ReportInput): string {
  const parts = [`# 콘텐츠 주간 리포트 — ${input.week} 주\n`];
  parts.push(
    section("사이트(콘텐츠로 처음 온 사람)", "landings", input, (d) =>
      table(["출처", "처음 온 곳", "사람", "로그인", "리딩"], (d as Landing[]).map((l) => [l.source, l.landing, l.people, l.logged_in, l.read_after])),
    ),
  );
  parts.push(
    section("쇼츠 안내 페이지", "shorts", input, (d) =>
      table(
        ["칸", "사람", "처음 온 사람", "로그인", "리딩"],
        (d as ShortsTileRow[]).map((r) => [r.category, r.people, r.new_visitors, r.logged_in, r.read_after]),
      ),
    ),
  );
  parts.push(
    section("검색", "gsc", input, (d) =>
      table(
        ["검색어", "페이지", "클릭", "노출", "순위"],
        [...(d as SearchRow[])]
          .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
          .slice(0, 20)
          .map((r) => [r.query, r.page.replace(/^https?:\/\/[^/]+/, ""), r.clicks, r.impressions, r.position.toFixed(1)]),
      ),
    ),
  );
  parts.push(
    section("인스타 릴스", "instagram", input, (d) =>
      table(
        ["올린 때", "도달", "조회", "저장", "공유", "평균 시청(ms)", "3초 넘김", "링크"],
        (d as ReelStat[]).map((r) => [
          r.timestamp.slice(0, 10),
          r.metrics.reach ?? "-",
          r.metrics.views ?? "-",
          r.metrics.saved ?? "-",
          r.metrics.shares ?? "-",
          r.metrics.ig_reels_avg_watch_time ?? "-",
          r.metrics.reels_skip_rate ?? "-",
          r.permalink,
        ]),
      ),
    ),
  );
  parts.push(
    section("유튜브 쇼츠", "youtube", input, (d) =>
      table(
        ["영상", "조회", "참여 조회", "평균 시청(초)", "좋아요", "공유"],
        (d as ShortStat[]).map((s) => [s.videoId, s.views, s.engagedViews, s.avgViewDurationSec, s.likes, s.shares]),
      ),
    ),
  );
  parts.push(
    section("쇼츠 이탈", "youtube", input, (d) =>
      table(
        ["영상", "길이(초)", "3초", "중간", "끝", "가장 많이 빠진 곳", "비슷한 길이 대비(0.5=중간)"],
        (d as ShortRow[]).map((s) => {
          if (s.retentionError) return [s.videoId, "-", "-", "-", "-", `못 받음: ${s.retentionError}`, "-"];
          const r = s.retention;
          if (!r) return [s.videoId, s.durationSec ?? "-", "-", "-", "-", "(데이터 없음)", "-"];
          const b = r.biggestDrop;
          const where = "fromSec" in b ? `${b.fromSec}~${b.toSec}초` : `${b.fromPct}~${b.toPct}% 지점`;
          const p = (x: number | undefined) => (x === undefined ? "-" : `${x}%`);
          return [s.videoId, s.durationSec ?? "-", p(r.at3sPct), p(r.midPct), p(r.endPct), `${where} (-${b.dropPct}%p)`, r.relative];
        }),
      ),
    ),
  );
  return parts.join("\n");
}

/** landings.sql 의 자리표시에 지인 제외 목록(회원번호 앞 8자리, 쉼표로)을 끼운다. 공개 저장소라 값은 env 로만 받는다 */
export function buildLandingsSql(sql: string, env: Record<string, string | undefined> = process.env): string {
  const raw = readEnv("CONTENT_EXCLUDED_USER_PREFIXES", env);
  const list = (raw ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  if (list.length === 0 || !list.every((x) => /^[0-9a-f]{8}$/.test(x)))
    throw new Error("연결 안 됨: CONTENT_EXCLUDED_USER_PREFIXES(회원번호 앞 8자리를 쉼표로)");
  return sql.replace("/*EXCLUDED_USER_PREFIXES*/", list.map((x) => `'${x}'`).join(","));
}

/** 이 폴더의 SQL 파일을 지인 제외 목록을 끼워 운영 DB 에 읽기 전용으로 돌린다 */
async function runContentSql<T>(file: string): Promise<T[]> {
  const pat = readEnv("SUPABASE_PAT");
  if (!pat) throw new Error("연결 안 됨: SUPABASE_PAT");
  const sql = buildLandingsSql(readFileSync(join(dirname(fileURLToPath(import.meta.url)), file), "utf8"));
  const ref = readEnv("SUPABASE_PROJECT_REF") ?? "etczntmzobherqyjoyvj";
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { authorization: `Bearer ${pat}`, "content-type": "application/json" },
    body: JSON.stringify({ query: sql, read_only: true }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T[];
}

const fetchLandings = () => runContentSql<Landing>("landings.sql");
const fetchShortsTiles = () => runContentSql<ShortsTileRow>("shorts-tiles.sql");

const curves: { videoId: string; durationSec?: number; points: RetentionPoint[] }[] = [];

async function main() {
  const { fetchSearchQueries } = await import("./sources/search-console.ts");
  const { fetchReels } = await import("./sources/instagram.ts");
  const { fetchShorts, fetchRetention, summarizeRetention, estimateDurationSec } = await import("./sources/youtube.ts");
  const day = (n: number) => new Date(Date.now() - n * 86400_000).toISOString().slice(0, 10);
  const week = day(0);
  const input: ReportInput = { week, sources: {}, errors: {} };
  const jobs: [Key, () => Promise<unknown>][] = [
    ["landings", fetchLandings],
    ["shorts", fetchShortsTiles],
    ["gsc", () => fetchSearchQueries({ start: day(10), end: day(3) })],
    ["instagram", () => fetchReels(day(28))],
    [
      "youtube",
      async () => {
        const rows: ShortRow[] = [];
        for (const s of await fetchShorts(day(28), day(0))) {
          const durationSec = estimateDurationSec(s);
          try {
            const points = await fetchRetention(s.videoId, day(28), day(0));
            curves.push({ videoId: s.videoId, durationSec, points });
            rows.push({ ...s, durationSec, retention: summarizeRetention(points, durationSec) });
          } catch (e) {
            // 영상 하나가 실패해도 나머지 줄은 살린다
            rows.push({ ...s, durationSec, retentionError: (e as Error).message });
          }
        }
        return rows;
      },
    ],
  ];
  for (const [key, job] of jobs) {
    try {
      input.sources[key] = await job();
    } catch (e) {
      input.errors[key] = (e as Error).message;
    }
  }
  const out = resolve(process.cwd(), "content-assets/reports", `${week}.md`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, buildReport(input));
  // 구간별 곡선 원본 — 장면표와 맞춰 어느 장면에서 빠졌는지 볼 때 쓴다
  if (curves.length) writeFileSync(out.replace(/\.md$/, "-retention.json"), JSON.stringify(curves));
  console.log(`리포트: ${out}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) void main();
