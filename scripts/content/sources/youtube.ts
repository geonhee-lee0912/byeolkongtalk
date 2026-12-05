// 유튜브 애널리틱스 — 쇼츠만, 영상별 조회·참여 조회·시청 시간. 읽기 전용.
// refresh token 은 scripts/content/youtube-login.ts 가 한 번 받아 .content-tokens.json 에 둔다.
import { type Env, type SourceCheck, DEFAULT_TOKENS_PATH, readEnv, readTokens } from "../creds.ts";

const SOURCE = "유튜브";
const METRICS = ["views", "engagedViews", "estimatedMinutesWatched", "averageViewDuration", "likes", "shares"];

export type ShortStat = { videoId: string; views: number; engagedViews: number; minutesWatched: number; avgViewDurationSec: number; likes: number; shares: number };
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
      likes: Number(v("likes")),
      shares: Number(v("shares")),
    };
  });
}

export async function fetchShorts(start: string, end: string, o: Opts = {}): Promise<ShortStat[]> {
  const token = await exchangeRefreshToken(o);
  const q = new URLSearchParams({
    ids: "channel==MINE",
    startDate: start,
    endDate: end,
    dimensions: "video",
    filters: "creatorContentType==SHORTS",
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
