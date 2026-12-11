import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LEGAL_ARCHIVE } from "./archive.ts";
import { CONSENT_EFFECTIVE_AT, CONSENT_VERSIONS } from "../consent/versions.ts";
import { kstDate } from "../admin-time.ts";

// 배포 날 시행일을 넣는 7군데가 한 날짜인지 잠근다. 어긋나면 미동의 정리(7일 계정 삭제·3개월 대화 삭제)가 문서와 다른 날 기준으로 돈다.
const BODY_FILES = [
  "components/legal/TermsBody.tsx",
  "components/legal/PrivacyBody.tsx",
  "components/legal/SensitiveConsentBody.tsx",
];

const FIX_LIST =
  "고칠 곳 7군데: components/legal/TermsBody.tsx:SHIM_DATE · components/legal/PrivacyBody.tsx:SHIM_DATE · components/legal/SensitiveConsentBody.tsx:SHIM_DATE · " +
  "lib/legal/archive.ts:LEGAL_ARCHIVE.terms live effective · lib/legal/archive.ts:LEGAL_ARCHIVE.privacy live effective · " +
  "lib/consent/versions.ts:CONSENT_VERSIONS(age14·terms·sensitive 세 값) · lib/consent/versions.ts:CONSENT_EFFECTIVE_AT";

test("시행일은 문서·등록표·동의 버전·시행 시각이 모두 같은 날이다", (t) => {
  const shims = BODY_FILES.map((f) => {
    const m = readFileSync(f, "utf8").match(/SHIM_DATE\s*=\s*"([^"]+)"/);
    assert.ok(m, `${f} 에서 SHIM_DATE 를 못 찾았다`);
    return { file: f, raw: m[1] };
  });
  const open = shims.filter((s) => s.raw.includes("○"));
  if (open.length === shims.length) return t.skip("시행일 미정 — 배포 날 한 커밋에 모두 넣는다");
  assert.equal(open.length, 0, `시행일이 일부만 채워졌다. 아직 ○ 가 남은 파일: ${open.map((s) => s.file).join(", ")}`);

  const dates = shims.map((s) => {
    const d = s.raw.match(/^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일$/);
    assert.ok(d, `${s.file} SHIM_DATE 모양이 'YYYY년 M월 D일' 이 아니다: ${s.raw}`);
    return `${d[1]}-${d[2].padStart(2, "0")}-${d[3].padStart(2, "0")}`;
  });
  const want = dates[0];
  const live = (doc: "terms" | "privacy") => LEGAL_ARCHIVE[doc].find((v) => v.body === "live")!.effective;
  const actual: Record<string, string> = {
    "TermsBody SHIM_DATE": dates[0],
    "PrivacyBody SHIM_DATE": dates[1],
    "SensitiveConsentBody SHIM_DATE": dates[2],
    "archive terms live effective": live("terms"),
    "archive privacy live effective": live("privacy"),
    "CONSENT_VERSIONS.age14": CONSENT_VERSIONS.age14,
    "CONSENT_VERSIONS.terms": CONSENT_VERSIONS.terms,
    "CONSENT_VERSIONS.sensitive": CONSENT_VERSIONS.sensitive,
    "CONSENT_EFFECTIVE_AT(KST)": kstDate(CONSENT_EFFECTIVE_AT.toISOString()),
  };
  const bad = Object.entries(actual).filter(([, v]) => v !== want);
  assert.equal(
    bad.length,
    0,
    `시행일이 어긋났다(기준 ${want}): ${bad.map(([k, v]) => `${k}=${v}`).join(", ")}. ${FIX_LIST}`,
  );
});
