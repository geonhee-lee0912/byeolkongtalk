import { test } from "node:test";
import assert from "node:assert/strict";
import { HOME_TAROT_ITEMS, HOME_SAJU_ITEMS, homeSajuItem, homeSajuYearTitle } from "./home-layout";

test("tarot_items_order_and_copy", () => {
  assert.deepEqual(
    HOME_TAROT_ITEMS.map((i) => [i.tag, i.title, i.desc, i.size]),
    [
      ["재회할 수 있을까", "재회할 수 있을까", "끝난 줄 알았던 인연, 다시 이어질 흐름", "long"],
      ["걔 속마음이 궁금해", "걔 속마음이 궁금해", "말 안 한 진짜 마음 · 연락 없는 이유", "long"],
      ["썸, 이 관계 어떻게 될까", "짝사랑·썸, 이어질까", "그 사람도 날 좋아할까 · 다가가도 될까", "long"],
      ["요즘 우리, 예전 같지 않아", "요즘 우리", "우리 괜찮을까?", "half"],
      ["그냥 별콩이한테 털어놓고 싶어", "직접 쓸게", "카드로 털어놓기", "half"],
    ],
  );
});

test("saju_items_order_and_copy", () => {
  assert.deepEqual(
    HOME_SAJU_ITEMS.map((i) => [i.concern, i.title, i.desc, i.size]),
    [
      ["love", "나 언제, 어떤 사람 만나?", "연애는 언제 · 결혼은 언제 · 어떤 사람과", "long"],
      ["partner", "그 사람이랑 나, 어떻게 될까", "잘 맞는 점, 부딪히는 점 · 재회까지", "long"],
      ["work", "일·진로·시험", "합격할지 · 이직할지 · 언제 움직일지", "long"],
      ["year", "올해·내년 흐름", "달마다 보는 한 해", "half"],
      ["free", "직접 쓸게", "내 사주에 묻기", "half"],
    ],
  );
});

test("year_title_by_season", () => {
  assert.equal(homeSajuYearTitle(new Date("2026-11-30T15:00:00Z")), "2027년 흐름");
  assert.equal(homeSajuYearTitle(new Date("2027-01-31T15:00:00Z")), "올해·내년 흐름");
  assert.equal(homeSajuYearTitle(new Date("2026-06-15T00:00:00Z")), "올해·내년 흐름");
});

// 사주 칸 그림 — 홈·사주 고민 적기·결과가 같이 쓴다. year 는 연도 판 그림이라 null(화면이 연도로 고른다)
test("saju_item_icons_and_lookup", () => {
  assert.deepEqual(
    HOME_SAJU_ITEMS.map((i) => [i.concern, i.icon]),
    [["love", "love_self"], ["partner", "compat"], ["work", "career_timing"], ["year", null], ["free", "nature_self"]],
  );
  assert.equal(homeSajuItem("partner").title, "그 사람이랑 나, 어떻게 될까");
});
