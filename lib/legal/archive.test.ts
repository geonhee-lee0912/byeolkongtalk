import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { LEGAL_ARCHIVE, type LegalDoc } from "./archive.ts";

const HOW_TO =
  "개정 절차: ① 지금 Body 파일을 components/legal/archive/<terms|privacy>-<YYYY-MM-DD>.tsx 로 그대로 복사해 얼린 뒤 그 판의 body 를 그 컴포넌트로 바꾸고 ② 새 판 줄을 \"live\" 로 더한다.";

const BODY_FILE: Record<LegalDoc, string> = {
  terms: "components/legal/TermsBody.tsx",
  privacy: "components/legal/PrivacyBody.tsx",
};
const DOCS: LegalDoc[] = ["terms", "privacy"];

for (const doc of DOCS) {
  test(`${doc}: live 는 정확히 하나이고 맨 끝이다`, () => {
    const list = LEGAL_ARCHIVE[doc];
    assert.ok(list.length >= 1);
    assert.equal(list.filter((v) => v.body === "live").length, 1, HOW_TO);
    assert.equal(list[list.length - 1].body, "live", HOW_TO);
  });

  test(`${doc}: effective 는 YYYY-MM-DD·오름차순·중복 없음`, () => {
    const dates = LEGAL_ARCHIVE[doc].map((v) => v.effective);
    for (const d of dates) assert.match(d, /^\d{4}-\d{2}-\d{2}$/);
    for (let i = 1; i < dates.length; i++) assert.ok(dates[i - 1] < dates[i], `${doc} 날짜가 오름차순·중복 없음이 아니다`);
  });

  test(`${doc}: live 판 effective 는 Body 파일 SHIM_DATE 와 같다`, (t) => {
    const src = readFileSync(BODY_FILE[doc], "utf8");
    const m = src.match(/SHIM_DATE\s*=\s*"([^"]+)"/);
    assert.ok(m, `${BODY_FILE[doc]} 에서 SHIM_DATE 를 못 찾았다`);
    if (m[1].includes("○")) return t.skip("시행일 미정");
    const d = m[1].match(/^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일$/);
    assert.ok(d, `SHIM_DATE 모양이 'YYYY년 M월 D일' 이 아니다: ${m[1]}`);
    const iso = `${d[1]}-${d[2].padStart(2, "0")}-${d[3].padStart(2, "0")}`;
    const live = LEGAL_ARCHIVE[doc].find((v) => v.body === "live")!;
    assert.equal(live.effective, iso, `시행일이 바뀌었으면 lib/legal/archive.ts 의 ${doc} live 판 effective 도 같이 바꾼다. ${HOW_TO}`);
  });

  test(`${doc}: 보관 컴포넌트 파일이 있는 판은 live 가 아니다`, () => {
    if (!existsSync("components/legal/archive")) return;
    for (const f of readdirSync("components/legal/archive")) {
      const m = f.match(new RegExp(`^${doc}-(\\d{4}-\\d{2}-\\d{2})\\.tsx$`));
      if (!m) continue;
      const v = LEGAL_ARCHIVE[doc].find((x) => x.effective === m[1]);
      assert.ok(v, `${f} 에 맞는 판이 등록표에 없다`);
      assert.notEqual(v.body, "live", `${f} 가 있으면 그 판은 live 가 아니다. ${HOW_TO}`);
    }
  });
}
