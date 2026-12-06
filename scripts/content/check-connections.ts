// 매체 다섯 곳 연결 확인 — 매체마다 ✅/❌ 한 줄. 하나라도 실패하면 exit 1. 토큰 값은 출력하지 않는다.
// 실행: <env 올린 셸> node --import tsx scripts/content/check-connections.ts
import type { SourceCheck } from "./creds.ts";
import { checkSearchConsole } from "./sources/search-console.ts";
import { checkNaverSearchAd } from "./sources/naver-searchad.ts";
import { checkNaverDatalab } from "./sources/naver-datalab.ts";
import { checkInstagram } from "./sources/instagram.ts";
import { checkYoutube } from "./sources/youtube.ts";

const checks: [string, () => Promise<SourceCheck>][] = [
  ["서치콘솔", () => checkSearchConsole()],
  ["네이버 키워드 도구", () => checkNaverSearchAd()],
  ["네이버 데이터랩", () => checkNaverDatalab()],
  ["인스타그램", () => checkInstagram()],
  ["유튜브", () => checkYoutube()],
];

async function main() {
let failed = 0;
for (const [name, run] of checks) {
  let r: SourceCheck;
  try {
    r = await run();
  } catch (e) {
    r = { source: name, ok: false, detail: `오류: ${(e as Error).message}` };
  }
  if (!r.ok) failed++;
  console.log(`${r.ok ? "✅" : "❌"} ${r.source} — ${r.detail}`);
}
process.exit(failed ? 1 : 0);
}
void main();
