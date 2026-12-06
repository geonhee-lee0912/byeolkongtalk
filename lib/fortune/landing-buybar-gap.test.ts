// 아래 탭 위 고정 버튼 밑 빈 칸 — 12-06 제보(사주 상품 설명 페이지), 같은 방식의 화면 전부.
// sticky 버튼은 맨 아래까지 내리면 고정이 풀려 제자리로 돌아간다. 그 버튼을 담은 <main> 에 아래 여백이 있으면
// 그만큼 버튼과 아래 탭 사이가 빈다(pb-10 이면 40px). 빌드·타입은 이걸 못 잡아서 소스 계약으로 잠근다.
// 규칙: 버튼 칸엔 `cta-dock` 표시를 달고, 버튼이 없을 때도 있는 화면의 <main> 은 `has-[.cta-dock]:pb-0` 으로
// 버튼이 떠 있을 때만 아래 여백을 0 으로 한다.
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

/** 위치 바로 앞(가장 가까운) <main> 의 className — 사주 MBTI 처럼 한 파일에 <main> 이 둘인 곳이 있다 */
function mainClassBefore(src: string, at: number): string | null {
  const opens = [...src.slice(0, at).matchAll(/<main\b[^>]*className="([^"]*)"/g)];
  return opens.length ? opens[opens.length - 1][1] : null;
}

const BOTTOM_PAD = /(^|\s)(pb|py|p)-/;
const DROP_PAD_WITH_BAR = "has-[.cta-dock]:pb-0";

test("아래 탭 위 고정 버튼 칸엔 전부 cta-dock 표시가 있다", () => {
  const bars = [...tsxFiles("app"), ...tsxFiles("components")].flatMap((f) =>
    readFileSync(f, "utf8")
      .split("\n")
      .filter((l) => /\bsticky\b/.test(l) && l.includes("bottom-[calc(4rem"))
      .map((l) => ({ f, l })),
  );
  assert.ok(bars.length >= 5, `고정 버튼 칸이 ${bars.length}개뿐 — 탐색이 고장 났다`);
  for (const { f, l } of bars) assert.match(l, /\bcta-dock\b/, `${f}: cta-dock 없는 고정 버튼 칸`);
});

test("LandingBuyBar 를 담은 <main> 에는 아래 여백이 없다", () => {
  const users = tsxFiles("app").filter((f) => readFileSync(f, "utf8").includes("<LandingBuyBar"));
  // 사주 상품·궁합 2종·사주 MBTI — 하나라도 못 찾으면 탐색이 고장 난 것
  assert.ok(users.length >= 4, `LandingBuyBar 를 쓰는 페이지가 ${users.length}개뿐`);

  for (const f of users) {
    const src = readFileSync(f, "utf8");
    const cls = mainClassBefore(src, src.indexOf("<LandingBuyBar"));
    assert.ok(cls !== null, `${f}: 버튼을 담은 <main className> 을 못 찾음`);
    assert.doesNotMatch(cls, BOTTOM_PAD, `${f}: <main> 의 아래 여백(${cls}) 때문에 버튼 밑이 빈다`);
  }
});

test("버튼이 있다 없다 하는 화면의 <main> 은 버튼이 뜨면 아래 여백을 뺀다", () => {
  // 고르기 페이지 3개는 버튼이 고르기 칸(FortuneSajuPicker·DualSajuPicker) 안에 있고, 로그인·생일 입력 단계엔 버튼이 없다
  const files = [
    "components/tarot/SpreadPicker.tsx",
    "app/fortune/byeoljari/[shareId]/page.tsx",
    "app/fortune/[type]/buy/page.tsx",
    "app/fortune/compat/buy/page.tsx",
    "app/fortune/compat-social/buy/page.tsx",
  ];
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    const cls = mainClassBefore(src, src.length);
    assert.ok(cls !== null, `${f}: <main className> 을 못 찾음`);
    if (BOTTOM_PAD.test(cls)) assert.ok(cls.includes(DROP_PAD_WITH_BAR), `${f}: ${DROP_PAD_WITH_BAR} 없이 아래 여백(${cls})`);
  }
});
