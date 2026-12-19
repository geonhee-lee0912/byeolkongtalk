// 사주톡 재료 — 고민에 닿는 자리·시기를 결정적으로 계산한다.
// 별콩이는 십신·합·충을 직접 계산하지 않는다(여기서 계산한 값을 프롬프트로 받는다).
import { calcTemporalLuck, type DaeunPillar, type SajuResult } from "../calc.ts";
import { kstYearMonth, latestOnSaleYear } from "../../fortune/yearly.ts";
import {
  BRANCH_ELEMENT,
  STEM_ELEMENT,
  earthlySixClash,
  earthlySixCombo,
  elementRelation,
  heavenlyCombo,
  pairRelation,
  tenGod,
  type ElementRelation,
  type TenGod,
} from "../pairing.ts";
import type { SajuTalkConcern, SajuTalkDepth } from "./types.ts";

export type PillarKey = "year" | "month" | "day" | "hour" | "partner_day" | "luck_year" | "luck_daeun";

export interface MaterialLine {
  label: string;
  /** 한자 간지 — 짚는 기둥이 없는 요약 줄은 "" */
  hanja: string;
  /** "천간 오행·지지 오행" (예: 화·금). 기둥이 없으면 "" */
  element: string;
  tenGod?: TenGod;
  /** `{self}`·`{partner}` 는 formatTalkMaterial 에서 이름으로 바뀐다 */
  notes: string[];
  pillar?: PillarKey;
  current?: boolean;
}

export interface TalkMaterial {
  focus: MaterialLine[];
  timing: MaterialLine[];
  deepTitle: string | null;
  deep: MaterialLine[];
  pillarKeys: PillarKey[];
}

/** 십신이 '나'에게 뜻하는 것(초안 — 운영자 관문에서 함께 본다) */
export const TEN_GOD_SELF_MEANING: Record<TenGod, string> = {
  비견: "나와 같은 힘 — 주관·동료",
  겁재: "겨루는 힘 — 승부욕·나눠 갖기",
  식신: "표현하고 누리는 힘 — 재능·여유",
  상관: "튀어나가는 힘 — 말·끼·변화",
  편재: "넓게 움직이는 돈과 기회",
  정재: "차곡차곡 쌓는 돈과 성실",
  편관: "몰아치는 압박 — 도전·긴장",
  정관: "자리와 책임 — 직장·안정된 인연",
  편인: "남다른 생각 — 직관·전문 공부",
  정인: "받쳐 주는 힘 — 배움·자격·보살핌",
};

type GroupName = "관성" | "식상" | "재성" | "인성";
const GROUPS: Record<GroupName, [TenGod, TenGod]> = {
  관성: ["편관", "정관"],
  식상: ["식신", "상관"],
  재성: ["편재", "정재"],
  인성: ["편인", "정인"],
};

const STEM_PILLARS = [
  { key: "year", name: "연간" },
  { key: "month", name: "월간" },
  { key: "hour", name: "시간" },
] as const;

interface Found {
  key: "year" | "month" | "hour";
  name: string;
  god: TenGod;
}

const hourKnown = (s: SajuResult) => s.input.hourKnown !== false;

/** 일간을 뺀 천간(연·월·시 — 시는 시간 알 때만)의 십신 목록 */
function stemGods(saju: SajuResult): Found[] {
  const out: Found[] = [];
  for (const p of STEM_PILLARS) {
    if (p.key === "hour" && !hourKnown(saju)) continue;
    out.push({ key: p.key, name: p.name, god: tenGod(saju.dayStem, saju.pillars[p.key].stem) });
  }
  return out;
}

function inGroup(found: Found[], g: GroupName): Found[] {
  return found.filter((f) => GROUPS[g].includes(f.god));
}

const elementOf = (stem: string, branch: string) => `${STEM_ELEMENT[stem]}·${BRANCH_ELEMENT[branch]}`;

function pillarLine(
  saju: SajuResult,
  key: "year" | "month" | "day" | "hour",
  label: string,
  god?: TenGod,
  notes: string[] = []
): MaterialLine {
  const p = saju.pillars[key];
  return { label, hanja: p.hanja, element: elementOf(p.stem, p.branch), tenGod: god, notes, pillar: key };
}

// ───────── 시기 줄 ─────────

interface LuckPillar {
  stem: string;
  branch: string;
  hanja: string;
}

/** 일지·월지와의 육합/육충, 일간과의 천간합 */
function luckNotes(saju: SajuResult, luck: LuckPillar, withMonthBranch: boolean): string[] {
  const notes: string[] = [];
  const dayBr = saju.pillars.day.branch;
  if (earthlySixCombo(dayBr, luck.branch)) notes.push("일지와 육합 — 맺어지고 붙는 기운");
  if (earthlySixClash(dayBr, luck.branch)) notes.push("일지와 육충 — 부딪혀 흔들리는 기운");
  if (withMonthBranch) {
    const monBr = saju.pillars.month.branch;
    if (earthlySixCombo(monBr, luck.branch)) notes.push("월지와 육합 — 사회 자리가 맞물림");
    if (earthlySixClash(monBr, luck.branch)) notes.push("월지와 육충 — 사회 자리가 흔들림");
  }
  if (heavenlyCombo(saju.dayStem, luck.stem)) notes.push("일간과 천간합 — 끌어당기는 기운");
  return notes;
}

function luckLine(
  saju: SajuResult,
  label: string,
  luck: LuckPillar,
  extra: { pillar?: PillarKey; monthBranch?: boolean; love?: boolean }
): MaterialLine {
  const god = tenGod(saju.dayStem, luck.stem);
  const notes = luckNotes(saju, luck, extra.monthBranch ?? false);
  if (extra.love && isAttractionGod(saju, god)) notes.push("인연 기운");
  return {
    label,
    hanja: luck.hanja,
    element: elementOf(luck.stem, luck.branch),
    tenGod: god,
    notes,
    pillar: extra.pillar,
  };
}

/** 연애에서 끌리는 기운 갈래(성별·분포로 정해짐)에 이 십신이 드는가 */
function isAttractionGod(saju: SajuResult, god: TenGod): boolean {
  return GROUPS[attractionGroup(saju)].includes(god);
}

function attractionGroup(saju: SajuResult): "관성" | "재성" {
  const g = saju.input.gender;
  if (g === "female") return "관성";
  if (g === "male") return "재성";
  const found = stemGods(saju);
  return inGroup(found, "재성").length > inGroup(found, "관성").length ? "재성" : "관성";
}

function yearLines(saju: SajuResult, birthYear: number, years: number[], love: boolean): MaterialLine[] {
  return years.map((y) => {
    const luck = calcTemporalLuck(new Date(y, 6, 1), birthYear).year;
    return luckLine(saju, `${y}년`, luck, { pillar: "luck_year", love });
  });
}

function monthLines(saju: SajuResult, birthYear: number, base: Date, love: boolean): MaterialLine[] {
  const { year, month } = kstYearMonth(base);
  const out: MaterialLine[] = [];
  for (let i = 0; i < 12; i++) {
    const idx = month - 1 + i;
    const y = year + Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    const luck = calcTemporalLuck(new Date(y, m - 1, 15), birthYear).month;
    out.push(luckLine(saju, `${y}년 ${m}월`, luck, { love }));
  }
  return out;
}

function daeunLines(saju: SajuResult, daeun: DaeunPillar[], age: number): MaterialLine[] {
  return daeun.map((d) => ({
    label: `${d.startAge}~${d.endAge}세`,
    hanja: d.hanja,
    element: elementOf(d.stem, d.branch),
    tenGod: tenGod(saju.dayStem, d.stem),
    notes: luckNotes(saju, d, false),
    pillar: "luck_daeun" as const,
    current: d.startAge <= age && age <= d.endAge,
  }));
}

// ───────── 고민별 자리 ─────────

const DAY_SEAT_NOTE = (saju: SajuResult) => `일지의 기운은 ${BRANCH_ELEMENT[saju.pillars.day.branch]}`;

function spouseSeat(saju: SajuResult): MaterialLine {
  return pillarLine(saju, "day", "배우자 자리(일지)", undefined, [DAY_SEAT_NOTE(saju)]);
}

function societySeat(saju: SajuResult): MaterialLine {
  return pillarLine(saju, "month", "사회 자리(월주)", tenGod(saju.dayStem, saju.pillars.month.stem));
}

function attractionLine(saju: SajuResult): { line: MaterialLine; cited: PillarKey[] } {
  const group = attractionGroup(saju);
  const label = `연애에서 끌리는 기운 — ${group}(${GROUPS[group].join("·")})`;
  const hits = inGroup(stemGods(saju), group);
  if (hits.length === 0) {
    return {
      line: { label, hanja: "", element: "", notes: ["사주판에 없음 — 들어오는 해에 더 또렷"] },
      cited: [],
    };
  }
  const first = hits[0];
  const p = saju.pillars[first.key];
  return {
    line: {
      label,
      hanja: p.hanja,
      element: elementOf(p.stem, p.branch),
      tenGod: first.god,
      notes: [`${group} ${hits.length}개 — ${hits.map((h) => `${h.name}(${h.god})`).join("·")}`],
      pillar: first.key,
    },
    cited: hits.map((h) => h.key),
  };
}

function workCountLine(saju: SajuResult): { line: MaterialLine; cited: PillarKey[] } {
  const found = stemGods(saju);
  const names: GroupName[] = ["관성", "식상", "재성", "인성"];
  const cited: PillarKey[] = [];
  const parts = names.map((g) => {
    const hits = inGroup(found, g);
    for (const h of hits) cited.push(h.key);
    return hits.length ? `${g} ${hits.length}(${hits.map((h) => h.name).join("·")})` : `${g} 0`;
  });
  return { line: { label: "일 기운 네 갈래", hanja: "", element: "", notes: [parts.join(" · ")] }, cited };
}

const YEAR_RELATION_PHRASE: Record<ElementRelation, string> = {
  비화: "올해 기운이 나와 같은 결이라 힘이 겹침",
  생아: "올해 기운이 나를 받쳐 줌",
  아생: "내가 올해 기운에 힘을 쏟게 됨",
  극아: "올해 기운이 나를 누르는 편",
  아극: "내가 올해 기운을 다스리는 편",
};

// 두 사람 줄은 기운 이름을 notes 에 적는다 — 다른 줄(formatLine)처럼 뜻을 괄호로 붙여야 별콩이가 이름 대신 뜻으로 말한다(2026-12-19 '정인'·'상관' 노출)
const godWithMeaning = (g: TenGod): string => `${g}(${TEN_GOD_SELF_MEANING[g]})`;

function pairLines(a: SajuResult, b: SajuResult): MaterialLine[] {
  const rel = pairRelation(a, b);
  const bd = b.pillars.day;
  const notes: string[] = [];
  if (rel.heavenlyCombo) notes.push("일간끼리 천간합 — 서로 끌어당김");
  if (rel.sixCombo) notes.push("일지끼리 육합 — 척척 맞는 선");
  if (earthlySixClash(a.pillars.day.branch, bd.branch)) notes.push("일지끼리 육충 — 정면으로 부딪히는 선");
  notes.push(`연·월 기둥의 조화 ${rel.extraPillarHarmony}곳`);
  return [
    {
      label: "서로 보는 기운",
      hanja: bd.hanja,
      element: elementOf(bd.stem, bd.branch),
      tenGod: rel.tenGodAtoB,
      notes: [`{self}가 보는 {partner}: ${godWithMeaning(rel.tenGodAtoB)}`, `{partner}가 보는 {self}: ${godWithMeaning(rel.tenGodBtoA)}`],
      pillar: "partner_day",
    },
    { label: "끌림과 부딪힘", hanja: "", element: "", notes },
  ];
}

function pairYearLines(a: SajuResult, b: SajuResult, birthYear: number, years: number[]): MaterialLine[] {
  return years.map((y) => {
    const luck = calcTemporalLuck(new Date(y, 6, 1), birthYear).year;
    return {
      label: `${y}년`,
      hanja: luck.hanja,
      element: elementOf(luck.stem, luck.branch),
      notes: [`{self}: ${godWithMeaning(tenGod(a.dayStem, luck.stem))} · {partner}: ${godWithMeaning(tenGod(b.dayStem, luck.stem))}`],
      pillar: "luck_year" as const,
    };
  });
}

// ───────── 조립 ─────────

export function buildTalkMaterial(i: {
  saju: SajuResult;
  partner: SajuResult | null;
  concern: SajuTalkConcern;
  depth: SajuTalkDepth;
  timingExtra: boolean;
  base: Date;
  birthYear: number;
  daeun: DaeunPillar[] | null;
}): TalkMaterial {
  const { saju, depth, base, birthYear } = i;
  const partner = i.concern === "partner" ? i.partner : null;
  const concern: SajuTalkConcern = i.concern === "partner" && !partner ? "love" : i.concern;
  // 연도 흐름의 첫해 — 12월엔 남은 날이 얼마 없어 다음 해부터 본다(전 칸 공통, 운영자 12-13). 올해·내년 칸 이름(sajuYearTitle '2027년 흐름')과 같은 규칙.
  // 남은 12월은 이번 달 기운(월건)이 따로 들어간다. 그 밖의 달은 만든 해
  const createdYear = kstYearMonth(base).year;
  const Y = latestOnSaleYear(base);
  // 달별 — 올해·내년 칸은 12월이면 그 해 1~12월. 다른 칸은 만든 달부터 12달(이미 다음 해를 덮는다)
  const yearMonthBase = concern === "year" && Y > createdYear ? new Date(Y, 0, 15) : base;
  const love = concern === "love";
  const cited: PillarKey[] = [];

  // focus
  let focus: MaterialLine[];
  if (concern === "partner" && partner) {
    focus = pairLines(saju, partner);
  } else if (concern === "love") {
    const a = attractionLine(saju);
    cited.push(...a.cited);
    focus = [spouseSeat(saju), a.line];
  } else if (concern === "work") {
    const w = workCountLine(saju);
    cited.push(...w.cited);
    focus = [societySeat(saju), w.line];
  } else if (concern === "year") {
    const luck = calcTemporalLuck(new Date(Y, 6, 1), birthYear).year;
    const rel = elementRelation(saju.dayElement, STEM_ELEMENT[luck.stem]);
    focus = [
      luckLine(saju, `${Y}년 세운`, luck, { pillar: "luck_year", monthBranch: true }),
      pillarLine(saju, "day", "내 사주판과의 관계", undefined, [YEAR_RELATION_PHRASE[rel]]),
    ];
  } else {
    focus = [spouseSeat(saju), societySeat(saju)];
  }

  // timing
  let timing: MaterialLine[] = [];
  if (depth === "deep" || (depth === "light" && i.timingExtra)) {
    timing = yearLines(saju, birthYear, [Y, Y + 1], love);
  } else if (depth === "timing") {
    timing =
      i.timingExtra || concern === "year"
        ? monthLines(saju, birthYear, yearMonthBase, love)
        : yearLines(saju, birthYear, [Y, Y + 1], love);
    // 올해·내년 + 시기까지('달별 흐름') — 달별을 처음부터 주되, 시기 = 내년 두 글자라 연 줄도 그대로 둔다
    if (concern === "year") timing = [...yearLines(saju, birthYear, [Y, Y + 1], love), ...timing];
  }

  // deep
  let deepTitle: string | null = null;
  let deep: MaterialLine[] = [];
  if (depth === "deep") {
    if (concern === "love") {
      deepTitle = "인연 달력";
      deep = monthLines(saju, birthYear, base, true);
    } else if (concern === "partner" && partner) {
      deepTitle = "두 사람 3년";
      deep = pairYearLines(saju, partner, birthYear, [Y, Y + 1, Y + 2]);
    } else if (concern === "work") {
      const age = createdYear - birthYear;
      deep = i.daeun ? daeunLines(saju, i.daeun, age) : [];
      deepTitle = deep.length ? "10년 흐름" : null;
    } else if (concern === "year") {
      deepTitle = "달별 + 3년";
      deep = [
        ...monthLines(saju, birthYear, yearMonthBase, false),
        ...yearLines(saju, birthYear, [Y, Y + 1, Y + 2], false),
      ];
    } else {
      deepTitle = "앞으로 12달";
      deep = monthLines(saju, birthYear, base, false);
    }
  }

  const keys = new Set<PillarKey>(cited);
  for (const l of [...focus, ...timing, ...deep]) if (l.pillar) keys.add(l.pillar);
  if (!hourKnown(saju)) keys.delete("hour");
  return { focus, timing, deepTitle, deep, pillarKeys: [...keys] };
}

// ───────── 프롬프트 글 ─────────

function formatLine(l: MaterialLine, names: { self: string; partner?: string }): string {
  const sub = (s: string) => s.replaceAll("{self}", names.self).replaceAll("{partner}", names.partner ?? "상대");
  const head = [l.label, [l.hanja, l.element].filter(Boolean).join(" ")].filter(Boolean).join(" ");
  const god = l.tenGod ? ` · ${l.tenGod}(${TEN_GOD_SELF_MEANING[l.tenGod]})` : "";
  const cur = l.current ? " · 지금 나이" : "";
  const mark = l.pillar ? ` [PILLAR:${l.pillar}]` : "";
  const notes = l.notes.map((n) => `  · ${sub(n)}`).join("\n");
  return `- ${head}${god}${cur}${mark}${notes ? `\n${notes}` : ""}`;
}

export function formatTalkMaterial(m: TalkMaterial, names: { self: string; partner?: string }): string {
  const out: string[] = ["[이 고민에서 볼 자리]", ...m.focus.map((l) => formatLine(l, names))];
  if (m.timing.length) out.push("", "[시기]", ...m.timing.map((l) => formatLine(l, names)));
  if (m.deepTitle && m.deep.length)
    out.push("", `[깊은 판: ${m.deepTitle}]`, ...m.deep.map((l) => formatLine(l, names)));
  out.push("", `표시할 수 있는 기둥: ${m.pillarKeys.map((k) => `[PILLAR:${k}]`).join(" ") || "없음"}`);
  return out.join("\n");
}
