// 콘텐츠 조회 스크립트의 열쇠 읽기·토큰 저장.
// 열쇠는 .env.local(셸로 올림), 갱신되는 토큰은 저장소 밖 파일(기본 ~/.secrets/byeolkong-content-tokens.json).
// 저장소 밖에 두는 이유: 워크트리를 지워도 남고, 어느 체크아웃에서 돌려도 같은 파일이며, 커밋될 길이 없다. 값은 절대 출력하지 않는다.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export type SourceCheck = { source: string; ok: boolean; detail: string };
export type Env = Record<string, string | undefined>;

export const DEFAULT_TOKENS_PATH =
  process.env.CONTENT_TOKENS_FILE || join(homedir(), ".secrets", "byeolkong-content-tokens.json");

export function readEnv(name: string, env: Env = process.env): string | undefined {
  const v = env[name];
  return v && v.trim() ? v.trim() : undefined;
}

export function readTokens(path: string = DEFAULT_TOKENS_PATH): Record<string, unknown> {
  if (!existsSync(path)) return {};
  return JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
}

/** 기존 키를 지키며 덮어쓴다. 임시 파일 → rename 이라 도중에 죽어도 원본이 깨지지 않는다 */
export function writeTokensAtomic(patch: Record<string, unknown>, path: string = DEFAULT_TOKENS_PATH): void {
  const next = { ...readTokens(path), ...patch };
  // 주인만 읽게 — 새 폴더 0700, 토큰 파일 0600(리뷰 P2). 윈도에선 권한 비트가 무시된다
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(next, null, 2), { mode: 0o600 });
  renameSync(tmp, path);
}

/** HTTP 실패를 사람이 읽는 한 줄로 — 본문은 앞 120자만(토큰이 섞일 일 없는 오류 본문) */
export async function httpFail(res: Response): Promise<string> {
  const body = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 120);
  return `HTTP ${res.status}${body ? ` ${body}` : ""}`;
}
