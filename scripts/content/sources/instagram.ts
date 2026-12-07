// 인스타그램(메타 통합 로그인 · 시스템 사용자 토큰) — 릴스 지표·프로필 링크 탭. 읽기 전용.
// 12-07: 메타 새 개발자 화면이 통합 로그인만 줘서 페이스북 그래프 주소로 부른다. 시스템 사용자 토큰은 만료가 없어 갱신하지 않는다.
// 지표는 광고 노출을 뺀 자연 도달만 나온다.
import { type Env, type SourceCheck, readEnv } from "../creds.ts";

export const IG_GRAPH = "https://graph.facebook.com/v23.0";
// reels_skip_rate = 처음 3초 안에 넘긴 비율(메타 추정치·개발 중, 2025-12 추가). 없어지면 하나씩 받기로 나머지는 산다
export const REEL_METRICS = ["reach", "views", "likes", "comments", "saved", "shares", "ig_reels_avg_watch_time", "reels_skip_rate"] as const;
const SOURCE = "인스타그램";

export type ReelStat = { id: string; permalink: string; timestamp: string; caption: string; metrics: Record<string, number> };
type Opts = { fetchFn?: typeof fetch; env?: Env };

class SourceError extends Error {}

function creds(o: Opts) {
  const env = o.env ?? process.env;
  const token = readEnv("IG_ACCESS_TOKEN", env);
  const userId = readEnv("IG_USER_ID", env);
  if (!token || !userId) throw new SourceError("연결 안 됨: IG_ACCESS_TOKEN·IG_USER_ID");
  return { token, userId };
}

async function failOf(res: Response): Promise<SourceError> {
  const text = await res.text().catch(() => "");
  let code: number | undefined;
  try {
    code = (JSON.parse(text) as { error?: { code?: number } }).error?.code;
  } catch {
    /* 본문이 JSON 이 아님 */
  }
  if (code === 190) return new SourceError("토큰 무효 — 개발자 화면에서 시스템 사용자 토큰을 다시 만들어 IG_ACCESS_TOKEN 에 넣어야 해");
  return new SourceError(`HTTP ${res.status} ${text.replace(/\s+/g, " ").slice(0, 120)}`);
}

async function get(path: string, params: Record<string, string>, token: string, fetchFn: typeof fetch): Promise<Response> {
  const q = new URLSearchParams({ ...params, access_token: token });
  return fetchFn(`${IG_GRAPH}${path}?${q}`);
}

export function parseInsights(json: unknown): Record<string, number> {
  const data = (json as { data?: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] }).data ?? [];
  const out: Record<string, number> = {};
  for (const d of data) {
    const v = d.total_value?.value ?? d.values?.[0]?.value;
    if (typeof v === "number") out[d.name] = v;
  }
  return out;
}

async function reelInsights(id: string, token: string, fetchFn: typeof fetch): Promise<Record<string, number>> {
  const all = await get(`/${id}/insights`, { metric: REEL_METRICS.join(",") }, token, fetchFn);
  if (all.ok) return parseInsights(await all.json());
  if (all.status !== 400) throw await failOf(all);
  // 메타가 지표 하나를 없애면 묶음 요청 전체가 400 — 하나씩 다시 받아 나머지는 살린다
  const out: Record<string, number> = {};
  for (const m of REEL_METRICS) {
    const r = await get(`/${id}/insights`, { metric: m }, token, fetchFn);
    if (r.ok) Object.assign(out, parseInsights(await r.json()));
  }
  return out;
}

export async function fetchReels(since: string, o: Opts = {}): Promise<ReelStat[]> {
  const fetchFn = o.fetchFn ?? fetch;
  const { token, userId } = creds(o);
  const res = await get(`/${userId}/media`, { fields: "id,caption,media_product_type,permalink,timestamp", limit: "50" }, token, fetchFn);
  if (!res.ok) throw await failOf(res);
  const media = ((await res.json()) as { data: { id: string; caption?: string; media_product_type: string; permalink: string; timestamp: string }[] }).data;
  const sinceMs = Date.parse(since);
  const reels = media.filter((m) => m.media_product_type === "REELS" && Date.parse(m.timestamp.replace(/\+0000$/, "Z")) >= sinceMs);
  const out: ReelStat[] = [];
  for (const m of reels) {
    out.push({ id: m.id, permalink: m.permalink, timestamp: m.timestamp, caption: m.caption ?? "", metrics: await reelInsights(m.id, token, fetchFn) });
  }
  return out;
}

export async function fetchProfileLinkTaps(since: string, until: string, o: Opts = {}): Promise<number> {
  const fetchFn = o.fetchFn ?? fetch;
  const { token, userId } = creds(o);
  const toSec = (d: string) => String(Math.floor(Date.parse(d) / 1000));
  const res = await get(
    `/${userId}/insights`,
    { metric: "profile_links_taps", period: "day", metric_type: "total_value", since: toSec(since), until: toSec(until) },
    token,
    fetchFn,
  );
  if (!res.ok) throw await failOf(res);
  return parseInsights(await res.json()).profile_links_taps ?? 0;
}

export async function checkInstagram(o: Opts = {}): Promise<SourceCheck> {
  try {
    const fetchFn = o.fetchFn ?? fetch;
    const { token, userId } = creds(o);
    const res = await get(`/${userId}`, { fields: "username" }, token, fetchFn);
    if (!res.ok) throw await failOf(res);
    const { username } = (await res.json()) as { username: string };
    return { source: SOURCE, ok: true, detail: `@${username} · 시스템 사용자 토큰(만료 없음)` };
  } catch (e) {
    return { source: SOURCE, ok: false, detail: e instanceof SourceError ? e.message : `오류: ${(e as Error).message}` };
  }
}
