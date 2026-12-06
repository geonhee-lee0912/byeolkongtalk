import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SPREAD_INFO,
  TAG_SPREADS,
  EMOTION_TO_CATEGORY,
  getPositionLabels,
  getSpreadDescription,
  getSpreadOptionsForTag,
  type SpreadCategory,
} from "./spreads.ts";
import { YEAR_TAG } from "../emotions.ts";

// SPREAD_INFO.starCost = 상품 가격. 화면·서버는 lib/tarot/pricing.ts 의 tarotPrice 로 읽는다.
test("옛 그룹(prod) 타로 가격은 카드 수로 정해진다 — 10·15·25·40·45·55", () => {
  const byCards: Record<number, number> = { 1: 10, 2: 15, 3: 25, 5: 40, 6: 45, 7: 55 };
  for (const [type, info] of Object.entries(SPREAD_INFO)) {
    assert.equal(info.starCost, byCards[info.cardCount], `${type} (${info.cardCount}장)`);
  }
});

// 스프레드 고르기 카드엔 설명 한 줄만 나간다 — 자리 이름 줄은 지웠다(spec 2026-10-25 §11). 설명이 실제 카드와 어긋나도 이제 옆에서 바로잡아 줄 줄이 없다.
const SHOWN = Object.entries(TAG_SPREADS).flatMap(([tag, spreads]) =>
  spreads.map((spread) => ({ tag, spread, category: EMOTION_TO_CATEGORY[tag as keyof typeof EMOTION_TO_CATEGORY] })),
);

test("자리 이름이 갈라지는 곳은 설명도 갈라진다 — 질문·카테고리 전용 자리에 기본 문장이 붙지 않게", () => {
  for (const { tag, spread, category } of SHOWN) {
    const labels = (c: SpreadCategory, t?: string) => getPositionLabels(spread, c, t).join("|");
    if (labels(category, tag) !== labels(category)) {
      assert.notEqual(getSpreadDescription(spread, category, tag), getSpreadDescription(spread, category), `${tag} · ${spread}: 질문 전용 자리인데 카테고리 문장`);
    }
    if (labels(category) !== labels("default")) {
      assert.notEqual(getSpreadDescription(spread, category), getSpreadDescription(spread, "default"), `${category} · ${spread}: 카테고리 전용 자리인데 기본 문장`);
    }
  }
});

test("화면에 나가는 설명은 50자 이하 — 길어지면 카드가 다시 빽빽해진다", () => {
  for (const { tag, spread, category } of SHOWN) {
    const d = getSpreadDescription(spread, category, tag);
    assert.ok([...d].length <= 50, `${tag} · ${spread}: ${[...d].length}자 — ${d}`);
  }
});

test("새해 고민 — 배열 6개, 7장·3장은 한 해용 자리 이름", () => {
  assert.deepEqual(getSpreadOptionsForTag(YEAR_TAG), ["one_card", "two_card", "three_card", "new_love_5", "stay_or_go_6", "potential_7"]);
  assert.deepEqual(getPositionLabels("three_card", "year", YEAR_TAG), ["상반기", "하반기", "한 해의 열쇠"]);
  assert.deepEqual(getPositionLabels("potential_7", "year", YEAR_TAG), ["지금의 나", "상반기", "하반기", "조언", "조심할 것", "기회", "한 해의 끝"]);
  assert.ok(!getPositionLabels("potential_7", "year", YEAR_TAG).includes("상대방"));
});

// 계약: 서버 리딩 생성은 고민이 가리키는 배열 분류를 전부 받아야 한다.
// 새해 고민('year')이 서버 하드코딩 목록에서 빠져 리딩 생성이 400 으로 막혔던 사고(12-06 리뷰).
test("모든 고민의 배열 분류를 서버가 받는다 — 목록은 한 곳(isSpreadCategory)", async () => {
  const { isSpreadCategory } = await import("./spreads");
  for (const [tag, cat] of Object.entries(EMOTION_TO_CATEGORY)) assert.ok(isSpreadCategory(cat), `${tag} → ${cat}`);
  assert.equal(isSpreadCategory("nope"), false);
  const route = (await import("node:fs")).readFileSync("app/api/consultations/tarot/route.ts", "utf8");
  assert.match(route, /isSpreadCategory\(body\.spreadCategory\)/);
  assert.doesNotMatch(route, /VALID_CATEGORIES/);
});
