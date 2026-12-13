import { test } from "node:test";
import assert from "node:assert/strict";
import { HOME_TAROT_ITEMS, HOME_SAJU_ITEMS, homeSajuYearTitle } from "./home-layout";

test("tarot_items_order_and_copy", () => {
  assert.deepEqual(
    HOME_TAROT_ITEMS.map((i) => [i.tag, i.title, i.desc, i.size]),
    [
      ["재회할 수 있을까", "재회할 수 있을까", "다시 이어질지 · 연락 올지", "long"],
      ["걔 속마음이 궁금해", "걔 속마음이 궁금해", "그 사람의 진짜 마음 · 연락 타이밍", "long"],
      ["썸, 이 관계 어떻게 될까", "짝사랑·썸, 이어질까", "날 좋아할까 · 다가가도 될지", "long"],
      ["요즘 우리, 예전 같지 않아", "요즘 우리", "권태기 · 다툼", "half"],
      ["그냥 별콩이한테 털어놓고 싶어", "직접 쓸게", "어떤 고민이든", "half"],
    ],
  );
});

test("saju_items_order_and_copy", () => {
  assert.deepEqual(
    HOME_SAJU_ITEMS.map((i) => [i.concern, i.title, i.desc, i.size]),
    [
      ["love", "나 언제, 어떤 사람 만나?", "연애 언제 할까 · 결혼 · 배우자상", "long"],
      ["partner", "그 사람이랑 나, 어떻게 될까", "궁합 · 재회 · 두 사람 사주로", "long"],
      ["work", "일·진로·시험", "붙을지 · 옮길지 · 언제가 좋을지", "long"],
      ["year", "올해·내년 흐름", "한 해 · 달별", "half"],
      ["free", "직접 쓸게", "어떤 고민이든", "half"],
    ],
  );
});

test("year_title_by_season", () => {
  assert.equal(homeSajuYearTitle(new Date("2026-11-30T15:00:00Z")), "2027년 흐름");
  assert.equal(homeSajuYearTitle(new Date("2027-01-31T15:00:00Z")), "올해·내년 흐름");
  assert.equal(homeSajuYearTitle(new Date("2026-06-15T00:00:00Z")), "올해·내년 흐름");
});
