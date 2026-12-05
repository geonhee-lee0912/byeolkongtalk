// 네이버 데이터랩 검색어 트렌드 — 상대값(기간 내 최대 = 100). 읽기 전용.
// 네이버 클라우드 NAVER API HUB 쪽이다 — developers.naver.com 앱 키로는 안 된다(12-05 실호출로 확인).
import { type Env, type SourceCheck, httpFail, readEnv } from "../creds.ts";

const URL_ = "https://naverapihub.apigw.ntruss.com/search-trend/v1/search";
const SOURCE = "네이버 데이터랩";

export type TimeUnit = "date" | "week" | "month";
export type Trend = { group: string; points: { period: string; ratio: number }[] };

export function buildTrendBody(groups: { name: string; keywords: string[] }[], start: string, end: string, timeUnit: TimeUnit): object {
  if (groups.length > 5) throw new Error("그룹은 최대 5개");
  for (const g of groups) if (g.keywords.length > 20) throw new Error(`그룹 ${g.name}: 키워드는 최대 20개`);
  return { startDate: start, endDate: end, timeUnit, keywordGroups: groups.map((g) => ({ groupName: g.name, keywords: g.keywords })) };
}

export function parseTrend(json: unknown): Trend[] {
  const results = (json as { results?: { title: string; data: { period: string; ratio: number }[] }[] }).results ?? [];
  return results.map((r) => ({ group: r.title, points: r.data.map((d) => ({ period: d.period, ratio: d.ratio })) }));
}

class SourceError extends Error {}

export async function fetchTrend(
  groups: { name: string; keywords: string[] }[],
  start: string,
  end: string,
  timeUnit: TimeUnit,
  fetchFn: typeof fetch = fetch,
  env: Env = process.env,
): Promise<Trend[]> {
  const id = readEnv("NAVER_DATALAB_CLIENT_ID", env);
  const secret = readEnv("NAVER_DATALAB_CLIENT_SECRET", env);
  if (!id || !secret) throw new SourceError("연결 안 됨: NAVER_DATALAB_CLIENT_ID·SECRET");
  const res = await fetchFn(URL_, {
    method: "POST",
    headers: { "X-NCP-APIGW-API-KEY-ID": id, "X-NCP-APIGW-API-KEY": secret, "Content-Type": "application/json" },
    body: JSON.stringify(buildTrendBody(groups, start, end, timeUnit)),
  });
  if (!res.ok) throw new SourceError(await httpFail(res));
  return parseTrend(await res.json());
}

export async function checkNaverDatalab(fetchFn: typeof fetch = fetch, env: Env = process.env): Promise<SourceCheck> {
  try {
    const end = new Date().toISOString().slice(0, 10);
    const start = new Date(Date.now() - 28 * 86400_000).toISOString().slice(0, 10);
    const t = await fetchTrend([{ name: "타로", keywords: ["타로"] }], start, end, "week", fetchFn, env);
    return { source: SOURCE, ok: true, detail: `'타로' 최근 4주 ${t[0]?.points.length ?? 0}개 구간` };
  } catch (e) {
    return { source: SOURCE, ok: false, detail: e instanceof SourceError ? e.message : `오류: ${(e as Error).message}` };
  }
}
