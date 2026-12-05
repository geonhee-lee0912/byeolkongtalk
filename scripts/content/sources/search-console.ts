// 구글 서치콘솔 — 서비스 계정(JWT) → 검색어·페이지별 클릭/노출. 읽기 전용.
import { readFileSync } from "node:fs";
import { SignJWT, importPKCS8 } from "jose";
import { type Env, type SourceCheck, httpFail, readEnv } from "../creds.ts";

const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SOURCE = "서치콘솔";

type ServiceAccount = { client_email: string; private_key: string };
export type SearchRow = { query: string; page: string; clicks: number; impressions: number; ctr: number; position: number };

export async function buildServiceAccountJwt(sa: ServiceAccount, nowSec: number): Promise<string> {
  const key = await importPKCS8(sa.private_key, "RS256");
  return new SignJWT({ scope: SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setAudience(TOKEN_URL)
    .setIssuedAt(nowSec)
    .setExpirationTime(nowSec + 3600)
    .sign(key);
}

export function parseSearchRows(json: unknown): SearchRow[] {
  const rows = (json as { rows?: { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number }[] }).rows ?? [];
  return rows.map((r) => ({
    query: r.keys?.[0] ?? "",
    page: r.keys?.[1] ?? "",
    clicks: r.clicks,
    impressions: r.impressions,
    ctr: r.ctr,
    position: r.position,
  }));
}

class SourceError extends Error {}

async function accessToken(env: Env, fetchFn: typeof fetch): Promise<string> {
  const file = readEnv("GSC_SERVICE_ACCOUNT_FILE", env);
  if (!file) throw new SourceError("연결 안 됨: GSC_SERVICE_ACCOUNT_FILE");
  const sa = JSON.parse(readFileSync(file, "utf8")) as ServiceAccount;
  const assertion = await buildServiceAccountJwt(sa, Math.floor(Date.now() / 1000));
  const res = await fetchFn(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!res.ok) throw new SourceError(`토큰 실패: ${await httpFail(res)}`);
  return ((await res.json()) as { access_token: string }).access_token;
}

async function query(env: Env, fetchFn: typeof fetch, body: object): Promise<unknown> {
  if (!readEnv("GSC_SERVICE_ACCOUNT_FILE", env)) throw new SourceError("연결 안 됨: GSC_SERVICE_ACCOUNT_FILE");
  const site = readEnv("GSC_SITE_URL", env);
  if (!site) throw new SourceError("연결 안 됨: GSC_SITE_URL");
  const token = await accessToken(env, fetchFn);
  const res = await fetchFn(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`,
    { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) },
  );
  if (!res.ok) throw new SourceError(await httpFail(res));
  return res.json();
}

export async function fetchSearchQueries(opts: { start: string; end: string; fetchFn?: typeof fetch; env?: Env }): Promise<SearchRow[]> {
  const json = await query(opts.env ?? process.env, opts.fetchFn ?? fetch, {
    startDate: opts.start,
    endDate: opts.end,
    dimensions: ["query", "page"],
    rowLimit: 25000,
  });
  return parseSearchRows(json);
}

export async function checkSearchConsole(fetchFn: typeof fetch = fetch, env: Env = process.env): Promise<SourceCheck> {
  try {
    const end = new Date(Date.now() - 3 * 86400_000).toISOString().slice(0, 10);
    const start = new Date(Date.now() - 10 * 86400_000).toISOString().slice(0, 10);
    const json = (await query(env, fetchFn, { startDate: start, endDate: end, rowLimit: 1 })) as { rows?: { clicks: number; impressions: number }[] };
    const r = json.rows?.[0];
    return { source: SOURCE, ok: true, detail: `최근 7일 클릭 ${r?.clicks ?? 0} · 노출 ${r?.impressions ?? 0}` };
  } catch (e) {
    return { source: SOURCE, ok: false, detail: e instanceof SourceError ? e.message : `오류: ${(e as Error).message}` };
  }
}
