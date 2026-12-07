// 인스타그램(Instagram 로그인 방식) — 릴스 지표·프로필 링크 탭, 60일 토큰 갱신. 읽기 전용.
// 지표는 광고 노출을 뺀 자연 도달만 나온다.
import { createHash } from "node:crypto";
import { type Env, type SourceCheck, DEFAULT_TOKENS_PATH, httpFail, readEnv, readTokens, writeTokensAtomic } from "../creds.ts";

export const IG_GRAPH = "https://graph.instagram.com/v23.0";
// reels_skip_rate = 처음 3초 안에 넘긴 비율(메타 추정치·개발 중, 2025-12 추가). 없어지면 하나씩 받기로 나머지는 산다
export const REEL_METRICS = ["reach", "views", "likes", "comments", "saved", "shares", "ig_reels_avg_watch_time", "reels_skip_rate"] as const;
const SOURCE = "인스타그램";

export type ReelStat = { id: string; permalink: string; timestamp: string; caption: string; metrics: Record<string, number> };
type Opts = { fetchFn?: typeof fetch; env?: Env; tokensPath?: string };

class SourceError extends Error {}

/** env 토큰의 지문 — 파일에는 원문 대신 이것만 남긴다 */
function seedOf(token: string | undefined): string | undefined {
  return token ? createHash("sha256").update(token).digest("hex").slice(0, 16) : undefined;
}

function creds(o: Opts) {
  const env = o.env ?? process.env;
  const tokens = readTokens(o.tokensPath ?? DEFAULT_TOKENS_PATH);
  const envToken = readEnv("IG_ACCESS_TOKEN", env);
  // 갱신한 토큰(파일)은 그 갱신이 출발한 env 토큰이 그대로일 때만 쓴다. 운영자가 env 에 새 토큰을 넣으면
  // (만료·폐기 복구) 그게 이긴다 — 파일이 늘 이기면 죽은 토큰에 갇혀 손으로 파일을 지워야 했다.
  const fileToken = tokens.ig_access_token as string | undefined;
  const token = fileToken && (!envToken || tokens.ig_seed === seedOf(envToken)) ? fileToken : envToken;
  const userId = readEnv("IG_USER_ID", env);
  if (!token || !userId) throw new SourceError("연결 안 됨: IG_ACCESS_TOKEN·IG_USER_ID");
  return { token, userId, envToken, expiresAt: token === fileToken ? (tokens.ig_expires_at as string | undefined) : undefined };
}

async function failOf(res: Response): Promise<SourceError> {
  const text = await res.text().catch(() => "");
  let code: number | undefined;
  try {
    code = (JSON.parse(text) as { error?: { code?: number } }).error?.code;
  } catch {
    /* 본문이 JSON 이 아님 */
  }
  if (code === 190) return new SourceError("토큰 만료 또는 무효 — 새 토큰을 받아 IG_ACCESS_TOKEN 에 넣어야 해");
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

export async function refreshIgToken(o: Opts = {}): Promise<{ ok: boolean; expiresInDays?: number; detail: string }> {
  try {
    const fetchFn = o.fetchFn ?? fetch;
    const { token, envToken } = creds(o);
    const q = new URLSearchParams({ grant_type: "ig_refresh_token", access_token: token });
    const res = await fetchFn(`https://graph.instagram.com/refresh_access_token?${q}`);
    if (!res.ok) return { ok: false, detail: `갱신 실패(기존 토큰 그대로): ${await httpFail(res)}` };
    const j = (await res.json()) as { access_token: string; expires_in: number };
    const days = Math.round(j.expires_in / 86400);
    writeTokensAtomic(
      {
        ig_access_token: j.access_token,
        ig_expires_at: new Date(Date.now() + j.expires_in * 1000).toISOString(),
        ig_seed: seedOf(envToken),
      },
      o.tokensPath ?? DEFAULT_TOKENS_PATH,
    );
    return { ok: true, expiresInDays: days, detail: `갱신됨 · ${days}일 남음` };
  } catch (e) {
    return { ok: false, detail: e instanceof SourceError ? e.message : `오류: ${(e as Error).message}` };
  }
}

export async function checkInstagram(o: Opts = {}): Promise<SourceCheck> {
  try {
    const fetchFn = o.fetchFn ?? fetch;
    const { token, userId, expiresAt } = creds(o);
    const res = await get(`/${userId}`, { fields: "username" }, token, fetchFn);
    if (!res.ok) throw await failOf(res);
    const { username } = (await res.json()) as { username: string };
    const left = expiresAt ? `토큰 ${Math.max(0, Math.round((Date.parse(expiresAt) - Date.now()) / 86400_000))}일 남음` : "토큰 남은 일수 모름(갱신 한 번 하면 표시)";
    return { source: SOURCE, ok: true, detail: `@${username} · ${left}` };
  } catch (e) {
    return { source: SOURCE, ok: false, detail: e instanceof SourceError ? e.message : `오류: ${(e as Error).message}` };
  }
}
