import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LEGAL_ARCHIVE, PRIVACY_PENDING_EFFECTIVE } from "./archive.ts";
import { CONSENT_EFFECTIVE_AT, CONSENT_VERSIONS } from "../consent/versions.ts";
import { kstDate } from "../admin-time.ts";

// 배포 날 시행일을 넣는 5군데(묶음)가 한 날짜인지 잠근다. 처리방침은 따로 간다(아래 마지막 테스트). 어긋나면 미동의 정리(7일 계정 삭제·3개월 대화 삭제)가 문서와 다른 날 기준으로 돈다.
const BODY_FILES = ["components/legal/TermsBody.tsx", "components/legal/SensitiveConsentBody.tsx"];
const PRIVACY_BODY = "components/legal/PrivacyBody.tsx";
const live = (doc: "terms" | "privacy") => LEGAL_ARCHIVE[doc].find((v) => v.body === "live")!.effective;
const shimOf = (f: string) => {
  const m = readFileSync(f, "utf8").match(/SHIM_DATE\s*=\s*"([^"]+)"/);
  assert.ok(m, `${f} 에서 SHIM_DATE 를 못 찾았다`);
  return m[1];
};
const toIso = (f: string, raw: string) => {
  const d = raw.match(/^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일$/);
  assert.ok(d, `${f} SHIM_DATE 모양이 'YYYY년 M월 D일' 이 아니다: ${raw}`);
  return `${d[1]}-${d[2].padStart(2, "0")}-${d[3].padStart(2, "0")}`;
};

const FIX_LIST =
  "고칠 곳 5군데(묶음): components/legal/TermsBody.tsx:SHIM_DATE · components/legal/SensitiveConsentBody.tsx:SHIM_DATE · " +
  "lib/legal/archive.ts:LEGAL_ARCHIVE.terms live effective · " +
  "lib/consent/versions.ts:CONSENT_VERSIONS(age14·terms·sensitive 세 값) · lib/consent/versions.ts:CONSENT_EFFECTIVE_AT. " +
  "처리방침은 묶음이 아니라 따로 간다: components/legal/PrivacyBody.tsx:SHIM_DATE · lib/legal/archive.ts:LEGAL_ARCHIVE.privacy live effective";

test("시행일은 문서·등록표·동의 버전·시행 시각이 모두 같은 날이다", (t) => {
  const shims = BODY_FILES.map((f) => ({ file: f, raw: shimOf(f) }));
  const open = shims.filter((s) => s.raw.includes("○"));
  if (open.length === shims.length) return t.skip("시행일 미정 — 배포 날 한 커밋에 모두 넣는다");
  assert.equal(open.length, 0, `시행일이 일부만 채워졌다. 아직 ○ 가 남은 파일: ${open.map((s) => s.file).join(", ")}`);

  const dates = shims.map((s) => toIso(s.file, s.raw));
  const want = dates[0];
  const actual: Record<string, string> = {
    "TermsBody SHIM_DATE": dates[0],
    "SensitiveConsentBody SHIM_DATE": dates[1],
    "archive terms live effective": live("terms"),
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

test("처리방침은 따로 간다 — 시행일 미정이면 자리표시 날짜, 정해지면 묶음 날짜보다 같거나 뒤", () => {
  const raw = shimOf(PRIVACY_BODY);
  const liveEff = live("privacy");
  if (raw.includes("○")) {
    assert.equal(
      liveEff,
      PRIVACY_PENDING_EFFECTIVE,
      `처리방침 시행일이 미정(○)인데 archive privacy live effective=${liveEff} 가 자리표시(${PRIVACY_PENDING_EFFECTIVE})가 아니다. ${FIX_LIST}`,
    );
    return;
  }
  const iso = toIso(PRIVACY_BODY, raw);
  assert.ok(
    iso >= CONSENT_VERSIONS.terms,
    `처리방침 시행일(${iso})이 동의 버전 날짜(${CONSENT_VERSIONS.terms})보다 앞섰다. ${FIX_LIST}`,
  );
  assert.equal(liveEff, iso, `archive privacy live effective(${liveEff}) 가 PrivacyBody SHIM_DATE(${iso}) 와 다르다. ${FIX_LIST}`);
});
