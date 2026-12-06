// 연도별 '판'이 있는 사주 상품 — 날짜·꼬리표 규칙만(설정·화면 없음, 순수 함수).
//
// 운영자 규칙(12-06):
//  ① 12월이 되면 같은 상품의 다음 해 판이 미리 생긴다(12월엔 두 판이 같이 보인다).
//  ② 1월이 되면 지난해 판이 없어진다.
//  ③ 이름에 '올해' 대신 연도를 넣는다('2027년 나의 연애 흐름').
// 기준 시각은 한국 시간 자정. 12월의 두 판은 다음 해 판이 앞.
//
// 🔴 판마다 저장 꼬리표(readings.emotion_tag 의 `fortune:` 뒤)가 달라야 한다 — 같은 꼬리표면
//    '이미 산 상품' 확인(lib/fortune/existing-lookup.ts)이 지난해 결과를 열어 새 판을 못 산다.
//    2026판은 옛 꼬리표 그대로(love_year·saju_full …) — 이미 산 결과가 계속 열린다.

export type YearlyBase = "love_year" | "wealth_year" | "career_timing" | "saju_full";

/** saju_full 은 '연간 사주 분석' 묶음의 대표 키(2026판 꼬리표이기도 하다). */
export const YEARLY_BASES: readonly YearlyBase[] = ["love_year", "wealth_year", "career_timing", "saju_full"];

/** 첫 판 연도 — 이 해의 꼬리표가 옛 이름표(연도 없음)다. */
export const FIRST_EDITION_YEAR = 2026;
const MAX_EDITION_YEAR = 2100;

export function isYearlyBase(t: string | null | undefined): t is YearlyBase {
  return typeof t === "string" && (YEARLY_BASES as readonly string[]).includes(t);
}

/** 한국 시간 연·월. */
export function kstYearMonth(now: Date): { year: number; month: number } {
  const k = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return { year: k.getUTCFullYear(), month: k.getUTCMonth() + 1 };
}

/** 지금 파는 판의 연도 — 12월엔 [다음 해, 올해], 그 밖엔 [올해]. 맨 앞이 최신 판. */
export function onSaleYears(now: Date): number[] {
  const { year, month } = kstYearMonth(now);
  return month === 12 ? [year + 1, year] : [year];
}

export function isOnSale(year: number, now: Date): boolean {
  return onSaleYears(now).includes(year);
}

export function latestOnSaleYear(now: Date): number {
  return onSaleYears(now)[0];
}

/** 판 꼬리표. 2026판은 옛 꼬리표, 연간 사주 분석 2027판은 이미 있던 `saju_2027`. */
export function editionKey(base: YearlyBase, year: number): string {
  if (year === FIRST_EDITION_YEAR) return base;
  return base === "saju_full" ? `saju_${year}` : `${base}_${year}`;
}

const YEAR_SUFFIX = /^(love_year|wealth_year|career_timing)_(\d{4})$/;
const SAJU_YEAR = /^saju_(\d{4})$/;

function validLaterYear(y: number): boolean {
  return y > FIRST_EDITION_YEAR && y <= MAX_EDITION_YEAR;
}

/** 꼬리표 → 묶음·연도. 판 꼬리표가 아니면 null. editionKey 의 역함수. */
export function parseEditionKey(key: string | null | undefined): { base: YearlyBase; year: number } | null {
  if (typeof key !== "string") return null;
  if (isYearlyBase(key)) return { base: key, year: FIRST_EDITION_YEAR };
  const m = YEAR_SUFFIX.exec(key);
  if (m) {
    const y = Number(m[2]);
    return validLaterYear(y) ? { base: m[1] as YearlyBase, year: y } : null;
  }
  const s = SAJU_YEAR.exec(key);
  if (s) {
    const y = Number(s[1]);
    return validLaterYear(y) ? { base: "saju_full", year: y } : null;
  }
  return null;
}

/** 첫 판 다음 해부터 지금 파는 최신 판까지의 판 꼬리표 전부 — 어드민 집계가 운세로 셀 꼬리표 목록에 더한다. */
export function laterEditionKeysThrough(now: Date): string[] {
  const out: string[] = [];
  for (let y = FIRST_EDITION_YEAR + 1; y <= latestOnSaleYear(now); y++) {
    for (const b of YEARLY_BASES) out.push(editionKey(b, y));
  }
  return out;
}

const STEMS_KR = "갑을병정무기경신임계";
const STEMS_HANJA = "甲乙丙丁戊己庚辛壬癸";
const BRANCHES_KR = "자축인묘진사오미신유술해";
const BRANCHES_HANJA = "子丑寅卯辰巳午未申酉戌亥";

/** 그 해의 간지(세운). 2026 = 병오(丙午), 2027 = 정미(丁未). */
export function yearGanji(year: number): { stem: string; branch: string; hanja: string; ganjiKr: string } {
  const s = (((year - 4) % 10) + 10) % 10;
  const b = (((year - 4) % 12) + 12) % 12;
  const stem = STEMS_KR[s];
  const branch = BRANCHES_KR[b];
  return { stem, branch, hanja: STEMS_HANJA[s] + BRANCHES_HANJA[b], ganjiKr: stem + branch };
}
