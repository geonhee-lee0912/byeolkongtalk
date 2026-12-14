// 결혼운 대운 주입 + 평생사주·결혼운 '← 지금 이 구간' (2026-12-14).
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFortuneSystem } from "./prompt.ts";
import { promptNeedsDaeun, marksDaeunNow, needsDaeun } from "./generic-report.ts";
import { calcSaju, calcDaeun, daeunNowAge, type SajuInput } from "@/lib/saju/calc";

const input: SajuInput = { year: 1990, month: 5, day: 15, hour: 14, minute: 0, gender: "female" };
const lunarInput: SajuInput = { ...input, year: 1995, month: 12, day: 20, isLunar: true }; // 양력으로는 1996년 2월 — 출생 연도가 바뀌는 경우

test("대운 지시문 종목: 평생사주·인생그래프·결혼운 — 저장(saju_data)은 앞의 둘만", () => {
  assert.equal(promptNeedsDaeun("marriage"), true);
  assert.equal(promptNeedsDaeun("life_full"), true);
  assert.equal(promptNeedsDaeun("life_graph"), true);
  assert.equal(promptNeedsDaeun("love_year"), false);
  assert.equal(needsDaeun("marriage"), false, "결혼운은 결과 화면 대운 표 없음(운영자 결정)");
});

test("지금 구간 표시 종목: 평생사주·결혼운만(인생그래프는 그대로)", () => {
  assert.equal(marksDaeunNow("life_full"), true);
  assert.equal(marksDaeunNow("marriage"), true);
  assert.equal(marksDaeunNow("life_graph"), false);
});

test("daeunNowAge 는 대운 표와 같은 셈(세는나이) — 대운이 시작하는 해의 나이 = startAge", () => {
  for (const inp of [input, lunarInput, { ...input, gender: "male" as const }]) {
    const daeun = calcDaeun(inp, 9);
    const birthYear = 2026 - daeunNowAge(inp, 2026) + 1;
    for (const d of daeun) {
      const startYear = birthYear + d.startAge - 1;
      assert.equal(daeunNowAge(inp, startYear), d.startAge);
    }
  }
});

test("결혼운 지시문: 대운 표 + 지금 구간 표시 + 시기 칸이 대운을 근거로", () => {
  const daeun = calcDaeun(input, 9);
  const nowAge = daeunNowAge(input, 2026); // 37
  const { staticPart, dynamicPart } = buildFortuneSystem("marriage", { saju: calcSaju(input), daeun, daeunNowAge: nowAge });
  const all = staticPart + dynamicPart;
  assert.ok(all.includes("[대운 — 10년 단위 인생 흐름]"));
  const marked = all.split("\n").filter((l) => l.includes("← 지금 이 구간"));
  assert.equal(marked.length, 1);
  const cur = daeun.find((d) => nowAge >= d.startAge && nowAge <= d.endAge)!;
  assert.ok(marked[0].includes(`${cur.startAge}~${cur.endAge}세`));
  assert.ok(all.includes("위 [대운] 표에서 결혼운이 무르익는 구간을 나이로 짚어"));
});

test("평생사주: 지금 나이를 넘기면 표시, 안 넘기면(인생그래프처럼) 표시 없음", () => {
  const daeun = calcDaeun(input, 9);
  const saju = calcSaju(input);
  const withAge = buildFortuneSystem("life_full", { saju, daeun, daeunNowAge: daeunNowAge(input, 2026) });
  assert.ok((withAge.staticPart + withAge.dynamicPart).includes("← 지금 이 구간"));
  const graph = buildFortuneSystem("life_graph", { saju, daeun });
  assert.ok(!(graph.staticPart + graph.dynamicPart).includes("← 지금 이 구간"));
});
