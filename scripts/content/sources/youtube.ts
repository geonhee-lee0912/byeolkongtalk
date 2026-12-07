// 유튜브 애널리틱스 — 쇼츠만, 영상별 조회·참여 조회·시청 시간 + 시청 지속(어디서 빠졌나). 읽기 전용.
// refresh token 은 scripts/content/youtube-login.ts 가 한 번 받아 .content-tokens.json 에 둔다.
import { type Env, type SourceCheck, DEFAULT_TOKENS_PATH, readEnv, readTokens } from "../creds.ts";

const SOURCE = "유튜브";
const METRICS = ["views", "engagedViews", "estimatedMinutesWatched", "averageViewDuration", "averageViewPercentage", "likes", "shares"];

export type ShortStat = {
  videoId: string;
  views: number;
  engagedViews: number;
  minutesWatched: number;
  avgViewDurationSec: number;
  avgViewPct: number;
  likes: number;
  shares: number;
};
/** 시청 지속 한 구간: ratio = 구간 끝(0.01~1.0), watch = 그 구간을 보던 비율(다시 보기로 1 넘을 수 있음), relative = 비슷한 길이 영상 대비(0.5가 중간) */
export type RetentionPoint = { ratio: number; watch: number; relative: number };
export type RetentionSummary = {
  at3sPct?: number;
  midPct: number;
  endPct: number;
  biggestDrop: { fromSec: number; toSec: number; dropPct: number } | { fromPct: number; toPct: number; dropPct: number };
  relative: number;
};
type Opts = { fetchFn?: typeof fetch; env?: Env; tokensPath?: string };

class SourceError extends Error {}

export async function exchangeRefreshToken(o: Opts = {}): Promise<string> {
  const env = o.env ?? process.env;
  const refresh = readTokens(o.tokensPath ?? DEFAULT_TOKENS_PATH).yt_refresh_token as string | undefined;
  if (!refresh) throw new SourceError("연결 안 됨: youtube-login 을 먼저 실행");
  const id = readEnv("YT_OAUTH_CLIENT_ID", env);
  const secret = readEnv("YT_OAUTH_CLIENT_SECRET", env);
  if (!id || !secret) throw new SourceError("연결 안 됨: YT_OAUTH_CLIENT_ID·SECRET");
  const res = await (o.fetchFn ?? fetch)("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh, client_id: id, client_secret: secret }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (text.includes("invalid_grant")) throw new SourceError("로그인이 풀렸어 — youtube-login 으로 다시 로그인");
    throw new SourceError(`토큰 실패: HTTP ${res.status}`);
  }
  return ((await res.json()) as { access_token: string }).access_token;
}

export function parseShortsReport(json: unknown): ShortStat[] {
  const j = json as { columnHeaders?: { name: string }[]; rows?: (string | number)[][] };
  const cols = (j.columnHeaders ?? []).map((c) => c.name);
  return (j.rows ?? []).map((row) => {
    const v = (name: string) => row[cols.indexOf(name)];
    return {
      videoId: String(v("video")),
      views: Number(v("views")),
      engagedViews: Number(v("engagedViews")),
      minutesWatched: Number(v("estimatedMinutesWatched")),
      avgViewDurationSec: Number(v("averageViewDuration")),
      avgViewPct: Number(v("averageViewPercentage")),
      likes: Number(v("likes")),
      shares: Number(v("shares")),
    };
  });
}

/** 평균 시청 시간 ÷ 평균 시청 비율 = 영상 길이(초, 반올림 오차 ±1초 안팎). 분석 API 권한만으로 길이를 얻는 길 */
export function estimateDurationSec(s: ShortStat): number | undefined {
  return s.avgViewPct > 0 ? Math.round((s.avgViewDurationSec * 1000) / s.avgViewPct) / 10 : undefined;
}

export function parseRetention(json: unknown): RetentionPoint[] {
  const j = json as { columnHeaders?: { name: string }[]; rows?: number[][] };
  const cols = (j.columnHeaders ?? []).map((c) => c.name);
  const at = (row: number[], name: string) => Number(row[cols.indexOf(name)]);
  return (j.rows ?? [])
    .map((row) => ({ ratio: at(row, "elapsedVideoTimeRatio"), watch: at(row, "audienceWatchRatio"), relative: at(row, "relativeRetentionPerformance") }))
    .sort((a, b) => a.ratio - b.ratio);
}

const DROP_WINDOW = 5; // 영상 길이의 5% 안에서 가장 크게 빠진 곳

/** 100구간 곡선을 한 줄로 — 3초·중간·끝에 남은 비율, 가장 크게 빠진 곳. 길이를 모르면 초 대신 % */
export function summarizeRetention(points: RetentionPoint[], durationSec: number | undefined): RetentionSummary | null {
  const n = points.length;
  if (n === 0) return null;
  const pct = (x: number) => Math.round(x * 100);
  let best = { j: 0, drop: -Infinity };
  for (let j = 0; j + DROP_WINDOW < n; j++) {
    const drop = points[j].watch - points[j + DROP_WINDOW].watch;
    if (drop >= best.drop) best = { j, drop }; // 같으면 뒤쪽 — 계단이 창 왼쪽 끝 바로 뒤에 오게
  }
  // 구간 j 는 [j/n, (j+1)/n) — 빠진 곳은 j 구간 시작부터 j+창 구간 시작 사이
  const fromR = best.j / n;
  const toR = (best.j + DROP_WINDOW) / n;
  const sec = (r: number) => Math.round(r * (durationSec ?? 0) * 10) / 10;
  const dropPct = pct(Math.max(0, best.drop));
  const out: RetentionSummary = {
    midPct: pct(points[Math.floor(n / 2) - 1].watch),
    endPct: pct(points[n - 1].watch),
    biggestDrop: durationSec
      ? { fromSec: sec(fromR), toSec: sec(toR), dropPct }
      : { fromPct: Math.round(fromR * 100), toPct: Math.round(toR * 100), dropPct },
    relative: Math.round((points.reduce((s, p) => s + p.relative, 0) / n) * 100) / 100,
  };
  if (durationSec) out.at3sPct = pct(points[Math.min(n - 1, Math.floor((3 / durationSec) * n))].watch);
  return out;
}

export async function fetchRetention(videoId: string, start: string, end: string, o: Opts = {}): Promise<RetentionPoint[]> {
  const token = await exchangeRefreshToken(o);
  const q = new URLSearchParams({
    ids: "channel==MINE",
    startDate: start,
    endDate: end,
    dimensions: "elapsedVideoTimeRatio",
    filters: `video==${videoId}`,
    metrics: "audienceWatchRatio,relativeRetentionPerformance",
  });
  const res = await (o.fetchFn ?? fetch)(`https://youtubeanalytics.googleapis.com/v2/reports?${q}`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new SourceError(`HTTP ${res.status} ${(await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 120)}`);
  return parseRetention(await res.json());
}

export async function fetchShorts(start: string, end: string, o: Opts = {}): Promise<ShortStat[]> {
  const token = await exchangeRefreshToken(o);
  const q = new URLSearchParams({
    ids: "channel==MINE",
    startDate: start,
    endDate: end,
    dimensions: "video",
    // 값은 소문자 — 대문자 SHORTS 는 400 Invalid value (12-07 실호출로 확인)
    filters: "creatorContentType==shorts",
    metrics: METRICS.join(","),
    sort: "-views",
    maxResults: "50",
  });
  const res = await (o.fetchFn ?? fetch)(`https://youtubeanalytics.googleapis.com/v2/reports?${q}`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new SourceError(`HTTP ${res.status} ${(await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 120)}`);
  return parseShortsReport(await res.json());
}

export async function checkYoutube(o: Opts = {}): Promise<SourceCheck> {
  try {
    const end = new Date().toISOString().slice(0, 10);
    const start = new Date(Date.now() - 28 * 86400_000).toISOString().slice(0, 10);
    const rows = await fetchShorts(start, end, o);
    return { source: SOURCE, ok: true, detail: `최근 4주 쇼츠 ${rows.length}개 · 조회 ${rows.reduce((s, r) => s + r.views, 0)}` };
  } catch (e) {
    return { source: SOURCE, ok: false, detail: e instanceof SourceError ? e.message : `오류: ${(e as Error).message}` };
  }
}
