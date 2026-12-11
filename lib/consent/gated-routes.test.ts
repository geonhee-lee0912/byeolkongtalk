// 계약: AI 를 부르거나 별을 쓰는 API 는 requireConsent 를 반드시 거친다. 새 라우트가 빠져나가지 못하게
// app/api 아래 route.ts 를 전부 읽어 (a) 명시 목록 (b) 본문 패턴 (c) 제외 접두사를 단언한다.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const API = path.resolve(import.meta.dirname, "../../app/api");

// (a) 반드시 게이트가 있어야 하는 라우트.
const GATED = [
  "consultations/tarot/chat",
  "consultations/saju/chat",
  "consultations/tarot",
  "consultations/tarot/clarifier",
  "fortune/create",
  "byeolmaru/narrative",
  "byeolmaru/card-narrative",
  "byeolmaru/pair-narrative",
  "byeolmaru/daily-report",
  "byeolmaru/subscribe",
  "readings",
  "readings/continue",
  "readings/[id]/extend",
  "relationship/extend",
  "relationship/sim",
  "relationship/slot",
  "relationship/pass",
  "relationship",
  "stars/spend",
].map((r) => `${r}/route.ts`);

// (b) AI 호출·별 소모 신호. 결제 RPC 래퍼(passes/subscription/slots)의 export 이름도 포함한다.
const SPEND_OR_AI =
  /\b(streamChat|generateOnce|repairOddWord|resolveSensitive|spendStars|create_relationship|purchasePass|purchaseByeolmaruSubscription|purchaseSlot|purchase_relationship_pass|purchase_byeolmaru_subscription)\b/;

// (c) 게이트를 두면 안 되는 곳 — 결제·인증·운영자·크론·동의 화면 자체.
const EXCLUDED = ["admin/", "cron/", "auth/", "payment/", "payments/", "consent/"];

// 신호가 있어도 게이트가 필요 없는 라우트(이유 필수).
const ALLOWLIST: Record<string, string> = {};

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name === "route.ts") out.push(p);
  }
  return out;
}
const files = walk(API).map((p) => ({ rel: path.relative(API, p).split(path.sep).join("/"), src: fs.readFileSync(p, "utf8") }));
const excluded = (rel: string) => EXCLUDED.some((p) => rel.startsWith(p));
const has = (src: string) => src.includes("requireConsent(");

test("(a) 명시 목록의 라우트는 모두 requireConsent 를 부른다", () => {
  const byRel = new Map(files.map((f) => [f.rel, f.src]));
  const bad = GATED.filter((r) => !byRel.has(r) || !has(byRel.get(r)!));
  assert.deepEqual(bad, [], `게이트 없음/파일 없음:\n${bad.join("\n")}`);
});

test("(b) AI·별 소모 신호가 있는 라우트는 requireConsent 를 부른다", () => {
  const bad = files
    .filter((f) => !excluded(f.rel) && !(f.rel in ALLOWLIST) && SPEND_OR_AI.test(f.src) && !has(f.src))
    .map((f) => f.rel);
  assert.deepEqual(bad, [], `게이트 없음:\n${bad.join("\n")}`);
});

test("(c) 제외 접두사 아래에는 requireConsent 가 없다", () => {
  const bad = files.filter((f) => excluded(f.rel) && has(f.src)).map((f) => f.rel);
  assert.deepEqual(bad, [], `있으면 안 됨:\n${bad.join("\n")}`);
});

test("허용 목록 항목은 실제로 존재하고 신호가 있다(낡은 항목 방지)", () => {
  for (const r of Object.keys(ALLOWLIST)) {
    const f = files.find((x) => x.rel === r);
    assert.ok(f && SPEND_OR_AI.test(f.src), `낡은 허용 항목: ${r}`);
  }
});

// 계약: 스트리밍 상담은 턴 저장(대화·위기 기록)을 다 끝낸 뒤 철회 재확인(purgeIfRefusedAfterSave)을 한다 —
// 답이 나오는 사이 다른 탭에서 동의를 끄면 방금 저장한 것까지 지워야 한다. 위기 기록은 기다려서(await) 재확인보다 먼저 저장한다
for (const route of ["consultations/tarot/chat", "consultations/saju/chat"]) {
  test(`${route}: 저장 → 위기 기록 → 철회 재확인 → 닫기 순서`, () => {
    const src = fs.readFileSync(path.join(API, route, "route.ts"), "utf8");
    const insert = src.indexOf('from("messages").insert(');
    const alert = src.indexOf("await recordSensitiveAlert(");
    const purge = src.indexOf("await purgeIfRefusedAfterSave(");
    const close = src.indexOf("controller.close();", purge);
    assert.ok(insert > 0 && alert > insert && purge > alert && close > purge, "순서가 어긋났다");
    assert.ok(!src.includes("void recordSensitiveAlert("), "위기 기록을 기다리지 않는다");
  });
}

