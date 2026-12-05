// 네이버 검색광고 키워드 도구 — 월 검색수(PC·모바일). 읽기 전용, 광고비 안 씀.
import { createHmac } from "node:crypto";
import { type Env, type SourceCheck, httpFail, readEnv } from "../creds.ts";

const BASE = "https://api.searchad.naver.com";
const URI = "/keywordstool";
const SOURCE = "네이버 키워드 도구";

export type Volume = number | "<10";
export type KeywordVolume = { keyword: string; pc: Volume; mobile: Volume };

export function signSearchAd(timestamp: string, method: "GET", uri: string, secret: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${method}.${uri}`).digest("base64");
}

function toVolume(v: unknown): Volume {
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.includes("<")) return "<10";
  const n = Number(v);
  return Number.isFinite(n) ? n : "<10";
}

export function parseKeywordTool(json: unknown): KeywordVolume[] {
  const list = (json as { keywordList?: { relKeyword: string; monthlyPcQcCnt: unknown; monthlyMobileQcCnt: unknown }[] }).keywordList ?? [];
  return list.map((k) => ({ keyword: k.relKeyword, pc: toVolume(k.monthlyPcQcCnt), mobile: toVolume(k.monthlyMobileQcCnt) }));
}

class SourceError extends Error {}

export async function fetchKeywordVolumes(hints: string[], fetchFn: typeof fetch = fetch, env: Env = process.env): Promise<KeywordVolume[]> {
  if (hints.length > 5) throw new Error("힌트 키워드는 최대 5개");
  const key = readEnv("NAVER_SEARCHAD_API_KEY", env);
  const secret = readEnv("NAVER_SEARCHAD_SECRET", env);
  const customer = readEnv("NAVER_SEARCHAD_CUSTOMER_ID", env);
  if (!key || !secret || !customer) throw new SourceError("연결 안 됨: NAVER_SEARCHAD_* 열쇠 3개");
  const ts = String(Date.now());
  const q = new URLSearchParams({ hintKeywords: hints.map((h) => h.replace(/\s+/g, "")).join(","), showDetail: "1" });
  const res = await fetchFn(`${BASE}${URI}?${q}`, {
    headers: { "X-Timestamp": ts, "X-API-KEY": key, "X-Customer": customer, "X-Signature": signSearchAd(ts, "GET", URI, secret) },
  });
  if (!res.ok) throw new SourceError(await httpFail(res));
  return parseKeywordTool(await res.json());
}

export async function checkNaverSearchAd(fetchFn: typeof fetch = fetch, env: Env = process.env): Promise<SourceCheck> {
  try {
    const rows = await fetchKeywordVolumes(["타로"], fetchFn, env);
    const top = rows.find((r) => r.keyword === "타로") ?? rows[0];
    return { source: SOURCE, ok: true, detail: top ? `'${top.keyword}' 월 검색 PC ${top.pc} · 모바일 ${top.mobile}` : "응답은 왔지만 결과 0개" };
  } catch (e) {
    return { source: SOURCE, ok: false, detail: e instanceof SourceError ? e.message : `오류: ${(e as Error).message}` };
  }
}
