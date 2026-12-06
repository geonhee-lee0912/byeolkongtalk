// 설명 페이지 아래 고정 버튼(LandingBuyBar) 밑 빈 칸 — 12-06 제보.
// sticky 버튼은 맨 아래까지 내리면 고정이 풀려 제자리로 돌아간다. 그 버튼을 담은 <main> 에 아래 여백이 있으면
// 그만큼 버튼과 아래 탭 사이가 빈다(pb-10 이면 40px). 빌드·타입은 이걸 못 잡아서 소스 계약으로 잠근다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? tsxFiles(p) : p.endsWith(".tsx") ? [p] : [];
  });
}

/** 버튼 바로 앞(가장 가까운) <main> 의 className — 사주 MBTI 처럼 한 파일에 <main> 이 둘인 곳이 있다 */
function mainClassBefore(src: string, at: number): string | null {
  const opens = [...src.slice(0, at).matchAll(/<main\b[^>]*className="([^"]*)"/g)];
  return opens.length ? opens[opens.length - 1][1] : null;
}

test("LandingBuyBar 를 담은 <main> 에는 아래 여백이 없다", () => {
  const users = tsxFiles("app").filter((f) => readFileSync(f, "utf8").includes("<LandingBuyBar"));
  // 사주 상품·궁합 2종·사주 MBTI — 하나라도 못 찾으면 탐색이 고장 난 것
  assert.ok(users.length >= 4, `LandingBuyBar 를 쓰는 페이지가 ${users.length}개뿐`);

  for (const f of users) {
    const src = readFileSync(f, "utf8");
    const cls = mainClassBefore(src, src.indexOf("<LandingBuyBar"));
    assert.ok(cls !== null, `${f}: 버튼을 담은 <main className> 을 못 찾음`);
    assert.doesNotMatch(cls, /(^|\s)(pb|py|p)-/, `${f}: <main> 의 아래 여백(${cls}) 때문에 버튼 밑이 빈다`);
  }
});
