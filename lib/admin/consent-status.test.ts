import { test } from "node:test";
import assert from "node:assert/strict";
import { CONSENT_VERSIONS } from "@/lib/consent/versions";
import { allGranted, consentedSignups, itemStatus, latestByItem, normalizeSummary, pct, type ConsentRecord } from "./consent-status";

const rec = (item: string, action: "granted" | "refused", created_at: string, version = CONSENT_VERSIONS.sensitive): ConsentRecord => ({
  item, action, version, screen: "consent_gate", platform: "web", created_at,
});

test("latestByItem: 한 항목에 동의→거부→재동의가 있으면 가장 최근 하나만", () => {
  const m = latestByItem([
    rec("sensitive", "granted", "2026-12-12T01:00:00Z"),
    rec("sensitive", "granted", "2026-12-12T03:00:00Z"),
    rec("sensitive", "refused", "2026-12-12T02:00:00Z"),
    rec("terms", "granted", "2026-12-12T01:00:00Z", CONSENT_VERSIONS.terms),
  ]);
  assert.equal(m.get("sensitive")?.action, "granted");
  assert.equal(m.get("sensitive")?.created_at, "2026-12-12T03:00:00Z");
  assert.equal(m.get("terms")?.action, "granted");
  assert.equal(m.get("age14"), undefined);
});

test("latestByItem: 모르는 항목 이름은 버린다", () => {
  assert.equal(latestByItem([rec("ad", "granted", "2026-12-12T01:00:00Z")]).size, 0);
});

test("itemStatus: 지금 버전 동의 / 옛 버전 / 거부 / 기록 없음", () => {
  assert.equal(itemStatus(rec("terms", "granted", "x", CONSENT_VERSIONS.terms), "terms").kind, "granted");
  const old = itemStatus(rec("terms", "granted", "x", "2026-01-01"), "terms");
  assert.equal(old.kind, "old");
  assert.match(old.label, /2026-01-01/);
  assert.equal(itemStatus(rec("sensitive", "refused", "x"), "sensitive").kind, "refused");
  const none = itemStatus(undefined, "age14");
  assert.equal(none.kind, "none");
  assert.equal(none.label, "아직 안 함");
});

test("normalizeSummary: 신규 줄이 없으면 0으로 채운다(사라지지 않는다)", () => {
  const s = normalizeSummary([
    { cohort: "existing", members: 16, all_granted: 1, age14_granted: 2, terms_granted: 2, sensitive_granted: 1, sensitive_refused: 1, ad_granted: 1, ad_withdrawn: 1 },
  ]);
  assert.equal(s.existing.members, 16);
  assert.equal(s.existing.sensitive_refused, 1);
  assert.deepEqual(s.new, { members: 0, all_granted: 0, age14_granted: 0, terms_granted: 0, sensitive_granted: 0, sensitive_refused: 0, ad_granted: 0, ad_withdrawn: 0 });
});

test("normalizeSummary: 숫자가 문자열로 와도 숫자로", () => {
  const s = normalizeSummary([{ cohort: "new", members: "3", all_granted: "2" }]);
  assert.equal(s.new.members, 3);
  assert.equal(s.new.all_granted, 2);
  assert.equal(s.new.ad_granted, 0);
});

test("pct: 회원 0명이면 —, 아니면 반올림한 정수 %", () => {
  assert.equal(pct(0, 0), "—");
  assert.equal(pct(1, 3), "33%");
  assert.equal(pct(2, 3), "67%");
  assert.equal(pct(5, 5), "100%");
});

const cur = (item: string, action: "granted" | "refused" = "granted", at = "2026-12-14T02:00:00Z"): ConsentRecord =>
  rec(item, action, at, CONSENT_VERSIONS[item as "terms"]);

test("allGranted: 세 항목 모두 지금 버전 동의일 때만", () => {
  assert.equal(allGranted([cur("age14"), cur("terms"), cur("sensitive")]), true);
  assert.equal(allGranted([cur("age14"), cur("terms")]), false);
  assert.equal(allGranted([cur("age14"), cur("terms"), cur("sensitive"), cur("sensitive", "refused", "2026-12-14T03:00:00Z")]), false);
  assert.equal(allGranted([cur("age14"), rec("terms", "granted", "x", "2026-01-01"), cur("sensitive")]), false);
});

test("consentedSignups: 오늘 = 오늘 기준 줄의 신규, 누적 = 기존+신규, 어드민은 뺀다", () => {
  const today = "2026-12-13T15:00:00.000Z"; // KST 12-14 0시
  const todayRows = [{ cohort: "existing", all_granted: 7 }, { cohort: "new", all_granted: 3 }];
  const allRows = [{ cohort: "existing", all_granted: 7 }, { cohort: "new", all_granted: 3 }];
  const ok = [cur("age14"), cur("terms"), cur("sensitive")];
  const admins = [
    { createdAt: "2026-12-14T01:00:00+00:00", records: ok },   // 오늘 가입·동의 → 둘 다에서 뺀다
    { createdAt: "2026-11-01T00:00:00+00:00", records: ok },   // 옛 가입·동의 → 누적에서만
    { createdAt: "2026-12-14T01:00:00+00:00", records: [] },   // 동의 안 함 → 안 뺀다
  ];
  assert.deepEqual(consentedSignups(todayRows, allRows, admins, today), { today: 2, all: 8 });
});

test("consentedSignups: 결과가 음수로 내려가지 않는다", () => {
  const ok = [cur("age14"), cur("terms"), cur("sensitive")];
  assert.deepEqual(consentedSignups([], [], [{ createdAt: "2026-12-14T01:00:00Z", records: ok }], "2026-12-13T15:00:00.000Z"), { today: 0, all: 0 });
});
