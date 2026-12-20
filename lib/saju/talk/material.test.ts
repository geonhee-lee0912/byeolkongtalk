import { test } from "node:test";
import assert from "node:assert/strict";
import { calcSaju, calcDaeun, type SajuInput, type SajuResult } from "../calc.ts";
import { pairRelation } from "../pairing.ts";
import { buildTalkMaterial, formatTalkMaterial, TEN_GOD_SELF_MEANING, type TalkMaterial } from "./material.ts";
import type { SajuTalkConcern, SajuTalkDepth } from "./types.ts";

const BASE = new Date(2026, 11, 13); // 2026-12-13
const BIRTH_YEAR = 1990;
const INPUT: SajuInput = { year: 1990, month: 5, day: 15, hour: 14, minute: 0, gender: "female" };
const female = calcSaju(INPUT);
const male = calcSaju({ ...INPUT, gender: "male" });
const partnerSaju = calcSaju({ year: 1992, month: 9, day: 3, hour: 9, minute: 0, gender: "male" });
const daeun = calcDaeun(INPUT, 9);

function build(
  o: Partial<{
    saju: SajuResult;
    partner: SajuResult | null;
    concern: SajuTalkConcern;
    depth: SajuTalkDepth;
    timingExtra: boolean;
    base: Date;
  }> = {}
): TalkMaterial {
  return buildTalkMaterial({
    saju: o.saju ?? female,
    partner: o.partner ?? null,
    concern: o.concern ?? "love",
    depth: o.depth ?? "light",
    timingExtra: o.timingExtra ?? false,
    base: o.base ?? BASE,
    birthYear: BIRTH_YEAR,
    daeun,
  });
}

test("love_female_uses_officer_star", () => {
  const m = build({ saju: female });
  assert.equal(m.focus[0].pillar, "day");
  const l = m.focus[1];
  assert.ok(
    l.tenGod === "편관" || l.tenGod === "정관" || l.notes.some((n) => n.includes("사주판에 없음")),
    JSON.stringify(l)
  );
  assert.ok(l.label.includes("관성"));
});

test("love_male_uses_wealth_star", () => {
  const l = build({ saju: male }).focus[1];
  assert.ok(
    l.tenGod === "편재" || l.tenGod === "정재" || l.notes.some((n) => n.includes("사주판에 없음")),
    JSON.stringify(l)
  );
  assert.ok(l.label.includes("재성"));
});

test("partner_with_partner_uses_pair_relation", () => {
  const m = build({ concern: "partner", partner: partnerSaju });
  const rel = pairRelation(female, partnerSaju);
  assert.equal(m.focus[0].tenGod, rel.tenGodAtoB);
  assert.equal(m.focus[0].pillar, "partner_day");
  assert.equal(m.focus[0].hanja, partnerSaju.pillars.day.hanja);
  assert.equal(m.focus.length, 2);
});

// 두 사람 재료 줄의 기운 이름엔 뜻이 괄호로 붙는다 — 이름만 넘기면 별콩이가 '정인'·'상관'을 손님에게 그대로 쓴다(2026-12-19 운영 대화 2건)
test("pair_notes_carry_meaning_with_ten_god_names", () => {
  const lines = [
    ...build({ concern: "partner", partner: partnerSaju }).focus,
    ...build({ concern: "partner", partner: partnerSaju, depth: "deep" }).deep,
  ];
  const notes = lines.flatMap((l) => l.notes);
  const named = notes.filter((n) => Object.keys(TEN_GOD_SELF_MEANING).some((g) => n.includes(g)));
  assert.ok(named.length >= 2, "서로 보는 기운 줄이 있어야 한다");
  for (const n of named) {
    for (const [god, meaning] of Object.entries(TEN_GOD_SELF_MEANING)) {
      const bare = n.split(`${god}(${meaning})`).join("");
      assert.ok(!bare.includes(god), `뜻 없이 이름만: ${n}`);
    }
  }
});

test("partner_without_partner_behaves_like_love", () => {
  assert.deepEqual(build({ concern: "partner", partner: null }), build({ concern: "love" }));
});

test("light_has_no_timing_unless_extra", () => {
  assert.equal(build({ depth: "light" }).timing.length, 0);
  const m = build({ depth: "light", timingExtra: true });
  // BASE 는 12월 — 연도 흐름은 다음 해부터
  assert.deepEqual(m.timing.map((l) => l.label), ["2027년", "2028년"]);
});

test("timing_extra_gives_12_months", () => {
  const m = build({ depth: "timing", timingExtra: true });
  assert.equal(m.timing.length, 12);
  assert.equal(m.timing[0].label, "2026년 12월");
  assert.equal(m.timing[1].label, "2027년 1월");
});

test("deep_ignores_timing_extra", () => {
  assert.deepEqual(
    build({ depth: "deep", timingExtra: true }).timing,
    build({ depth: "deep", timingExtra: false }).timing
  );
  assert.equal(build({ depth: "deep" }).timing.length, 2);
});

test("work_deep_daeun_marks_current", () => {
  const m = build({ concern: "work", depth: "deep" });
  assert.equal(m.deepTitle, "10년 흐름");
  assert.equal(m.deep.length, 9);
  assert.equal(m.deep.filter((l) => l.current).length, 1);
});

test("deep_titles_and_shapes_per_concern", () => {
  const love = build({ concern: "love", depth: "deep" });
  assert.equal(love.deepTitle, "인연 달력");
  assert.equal(love.deep.length, 12);
  const pair = build({ concern: "partner", partner: partnerSaju, depth: "deep" });
  assert.equal(pair.deepTitle, "두 사람 3년");
  assert.deepEqual(pair.deep.map((l) => l.label), ["2027년", "2028년", "2029년"]);
  assert.ok(pair.deep.every((l) => l.notes.some((n) => n.includes("{self}") && n.includes("{partner}"))));
  const year = build({ concern: "year", depth: "deep" });
  assert.equal(year.deepTitle, "달별 + 3년");
  assert.equal(year.deep.length, 15);
  const free = build({ concern: "free", depth: "deep" });
  assert.equal(free.deepTitle, "앞으로 12달");
  assert.equal(free.deep.length, 12);
  assert.equal(build({ depth: "light" }).deepTitle, null);
  assert.equal(build({ depth: "light" }).deep.length, 0);
});

test("year_line_uses_midyear", () => {
  const base = new Date(2027, 0, 15); // 2027-01-15 — 입춘 전
  const m = build({ concern: "year", depth: "light", base });
  const focusYear = m.focus.find((l) => l.pillar === "luck_year");
  assert.ok(focusYear);
  assert.equal(focusYear.hanja, "丁未");
  const t = build({ depth: "light", timingExtra: true, base });
  const line = t.timing.find((l) => l.label === "2027년");
  assert.equal(line?.hanja, "丁未");
});

test("hour_unknown_never_used", () => {
  const a = calcSaju({ ...INPUT, hour: null });
  assert.equal(a.input.hourKnown, false);
  // 시주만 다르게 바꾼 복사본 — 시주가 쓰이면 결과가 달라진다
  const b: SajuResult = {
    ...a,
    pillars: { ...a.pillars, hour: { stem: "경", branch: "자", hanja: "庚子" } },
  };
  const c: SajuResult = {
    ...a,
    pillars: { ...a.pillars, hour: { stem: "계", branch: "해", hanja: "癸亥" } },
  };
  for (const concern of ["love", "work", "free", "year"] as const) {
    const mb = build({ saju: b, concern, depth: "deep" });
    const mc = build({ saju: c, concern, depth: "deep" });
    assert.deepEqual(mb, mc);
    assert.ok(!mb.pillarKeys.includes("hour"));
  }
});

test("hour_known_is_counted", () => {
  const known = { ...female, input: { ...female.input, hourKnown: true } };
  const asHour: SajuResult = {
    ...known,
    pillars: { ...known.pillars, hour: { stem: "계", branch: "해", hanja: "癸亥" } },
  };
  const other: SajuResult = {
    ...known,
    pillars: { ...known.pillars, hour: { stem: "갑", branch: "자", hanja: "甲子" } },
  };
  assert.notDeepEqual(build({ saju: asHour, concern: "work" }), build({ saju: other, concern: "work" }));
});

test("pillar_keys_are_union_of_lines", () => {
  const m = build({ concern: "work", depth: "deep", timingExtra: false });
  assert.ok(m.pillarKeys.includes("month"));
  assert.ok(m.pillarKeys.includes("luck_year"));
  assert.ok(m.pillarKeys.includes("luck_daeun"));
  assert.equal(new Set(m.pillarKeys).size, m.pillarKeys.length);
});

test("format_has_no_korean_ganji", () => {
  const STEM_KR = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
  const BRANCH_KR = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];
  const ganji: string[] = [];
  for (let i = 0; i < 60; i++) ganji.push(STEM_KR[i % 10] + BRANCH_KR[i % 12]);
  assert.equal(ganji.length, 60);
  const concerns: SajuTalkConcern[] = ["love", "partner", "work", "year", "free"];
  const depths: SajuTalkDepth[] = ["light", "timing", "deep"];
  let sawHanja = false;
  for (const concern of concerns)
    for (const depth of depths)
      for (const timingExtra of [false, true]) {
        const text = formatTalkMaterial(
          build({ concern, depth, timingExtra, partner: concern === "partner" ? partnerSaju : null }),
          { self: "하늘", partner: "구름" }
        );
        for (const g of ganji) assert.ok(!text.includes(g), `${g} in ${concern}/${depth}/${timingExtra}`);
        if (/[一-鿿]{2}/.test(text)) sawHanja = true;
      }
  assert.ok(sawHanja);
  for (const v of Object.values(TEN_GOD_SELF_MEANING))
    for (const g of ganji) assert.ok(!v.includes(g));
});

test("format_structure", () => {
  const m = build({ concern: "love", depth: "timing", timingExtra: false });
  const text = formatTalkMaterial(m, { self: "하늘" });
  assert.ok(text.includes("[이 고민에서 볼 자리]"));
  assert.ok(text.includes("[시기]"));
  assert.ok(!text.includes("[깊은 판"));
  assert.ok(text.includes("표시할 수 있는 기둥:"));
  assert.ok(text.includes("[PILLAR:day]"));
  const deep = formatTalkMaterial(build({ concern: "love", depth: "deep" }), { self: "하늘" });
  assert.ok(deep.includes("[깊은 판: 인연 달력]"));
  const pair = formatTalkMaterial(build({ concern: "partner", partner: partnerSaju, depth: "deep" }), {
    self: "하늘",
    partner: "구름",
  });
  assert.ok(pair.includes("하늘") && pair.includes("구름"));
  assert.ok(!pair.includes("{self}") && !pair.includes("{partner}"));
});

test("year_timing_has_month_lines_from_start", () => {
  const m = build({ concern: "year", depth: "timing", timingExtra: false, base: new Date(2026, 5, 1) });
  // 연 줄(시기 = 내년) + 달별 12줄 — 사지 않아도
  assert.deepEqual(m.timing.slice(0, 2).map((l) => l.label), ["2026년", "2027년"]);
  assert.equal(m.timing.filter((l) => /년 \d+월$/.test(l.label)).length, 12);
  // 다른 고민은 그대로 — 사기 전엔 연 줄만
  assert.deepEqual(build({ concern: "love", depth: "timing", base: new Date(2026, 5, 1) }).timing.map((l) => l.label), ["2026년", "2027년"]);
});

test("year_uses_year_shown_on_card", () => {
  const dec = build({ concern: "year", depth: "light", base: new Date(2026, 11, 13) });
  assert.ok(dec.focus[0].label.startsWith("2027년"), dec.focus[0].label);
  const jun = build({ concern: "year", depth: "light", base: new Date(2026, 5, 1) });
  assert.ok(jun.focus[0].label.startsWith("2026년"), jun.focus[0].label);
  const deep = build({ concern: "year", depth: "deep", base: new Date(2026, 11, 13) });
  assert.deepEqual(deep.deep.slice(-3).map((l) => l.label), ["2027년", "2028년", "2029년"]);
  const t = build({ concern: "year", depth: "timing", base: new Date(2026, 11, 13) });
  assert.deepEqual(t.timing.slice(0, 2).map((l) => l.label), ["2027년", "2028년"]);
  // 다른 고민도 12월엔 다음 해부터(운영자 12-13) — 그 밖의 달은 만든 해부터
  assert.deepEqual(build({ concern: "love", depth: "deep", base: new Date(2026, 11, 13), timingExtra: false }).timing.map((l) => l.label), ["2027년", "2028년"]);
  assert.deepEqual(build({ concern: "work", depth: "timing", base: new Date(2026, 11, 13) }).timing.map((l) => l.label), ["2027년", "2028년"]);
  assert.deepEqual(build({ concern: "love", depth: "deep", base: new Date(2026, 5, 1), timingExtra: false }).timing.map((l) => l.label), ["2026년", "2027년"]);
  assert.deepEqual(build({ concern: "love", depth: "deep", base: new Date(2027, 0, 10), timingExtra: false }).timing.map((l) => l.label), ["2027년", "2028년"]);
});

test("year_month_lines_cover_shown_year_in_december", () => {
  // 12월에 '2027년 흐름'을 사면 달별은 2027년 1~12월 — 만든 달(2026-12)부터가 아니다
  const t = build({ concern: "year", depth: "timing", base: new Date(2026, 11, 13) });
  const months = t.timing.filter((l) => /년 \d+월$/.test(l.label)).map((l) => l.label);
  assert.equal(months[0], "2027년 1월");
  assert.equal(months[11], "2027년 12월");
  const deep = build({ concern: "year", depth: "deep", base: new Date(2026, 11, 13) });
  assert.equal(deep.deep[0].label, "2027년 1월");
  // 다른 달·다른 고민은 만든 달부터 그대로
  const jun = build({ concern: "year", depth: "timing", base: new Date(2026, 5, 1) });
  assert.equal(jun.timing.find((l) => /년 \d+월$/.test(l.label))?.label, "2026년 6월");
  const love = build({ concern: "love", depth: "deep", base: new Date(2026, 11, 13) });
  assert.equal(love.deep[0].label, "2026년 12월");
});
