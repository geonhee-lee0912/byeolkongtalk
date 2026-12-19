import { test } from "node:test";
import assert from "node:assert/strict";
import {
  recordReferralOnSignUp,
  grantPendingReferral,
  getOrCreateReferralCode,
  inviteView,
  inviteViewAfterConsent,
  referralCookieValue,
  type ReferralDb,
  type ReferralRow,
  type ChargeFn,
} from "./referral.ts";
import { REFERRAL_INVITEE_STARS, REFERRAL_INVITER_STARS } from "../constants.ts";

const CODE = "aaaaaaaa"; // A 의 코드
const CODE_OF_B = "bbbbbbbb";

// 메모리 가짜 — charge 는 같은 paymentId 를 한 번만 기록(RPC 멱등 흉내)
function makeFake() {
  const fake = {
    codes: new Map<string, string>([["A", CODE], ["B", CODE_OF_B]]),
    rows: new Map<string, ReferralRow>(),
    charges: [] as { userId: string; amount: number; paymentId: string; source: string }[],
    failCharge: undefined as string | undefined,
  };
  const db: ReferralDb = {
    async findInviterByCode(code) {
      for (const [u, c] of fake.codes) if (c === code) return u;
      return null;
    },
    async insertPending(r) {
      if (fake.rows.has(r.inviteeUserId)) return "exists";
      fake.rows.set(r.inviteeUserId, { id: `R-${r.inviteeUserId}`, inviterUserId: r.inviterUserId, code: r.code, grantedAt: null });
      return "inserted";
    },
    async findByInvitee(id) {
      return fake.rows.get(id) ?? null;
    },
    async markGranted(id) {
      const row = fake.rows.get(id);
      if (row && !row.grantedAt) row.grantedAt = new Date().toISOString();
    },
    async getCode(u) {
      return fake.codes.get(u) ?? null;
    },
    async insertCode(u, code) {
      if (fake.codes.has(u)) return "taken";
      for (const c of fake.codes.values()) if (c === code) return "taken";
      fake.codes.set(u, code);
      return "inserted";
    },
    async inviterSummary() {
      return { invitedCount: 0, starsEarned: 0 };
    },
  };
  const charge: ChargeFn = async (userId, amount, paymentId, source) => {
    if (fake.failCharge === paymentId) return { success: false };
    if (!fake.charges.some((c) => c.paymentId === paymentId)) {
      fake.charges.push({ userId, amount, paymentId, source });
    }
    return { success: true };
  };
  return { fake, db, charge };
}

const baseOf = (db: ReferralDb) => ({
  enabled: true,
  welcomeClaimed: true,
  cookieValue: CODE as string | undefined,
  inviteeUserId: "B",
  db,
});

test("enabled 가 false(앱 라우트)거나 웰컴이 안 나갔으면 적지 않는다", async () => {
  const { fake, db } = makeFake();
  assert.equal(await recordReferralOnSignUp({ ...baseOf(db), enabled: false }), "skipped");
  assert.equal(await recordReferralOnSignUp({ ...baseOf(db), welcomeClaimed: false }), "skipped");
  assert.equal(fake.rows.size, 0);
});

test("이상한 쿠키·없는 코드·본인 코드는 적지 않는다", async () => {
  const { fake, db } = makeFake();
  const base = baseOf(db);
  assert.equal(await recordReferralOnSignUp({ ...base, cookieValue: "BAD" }), "invalid_code");
  assert.equal(await recordReferralOnSignUp({ ...base, cookieValue: undefined }), "invalid_code");
  assert.equal(await recordReferralOnSignUp({ ...base, cookieValue: "zzzzzzzz" }), "no_inviter");
  assert.equal(await recordReferralOnSignUp({ ...base, cookieValue: CODE_OF_B, inviteeUserId: "B" }), "self");
  assert.equal(fake.rows.size, 0);
});

test("새 가입이면 대기 한 줄, 같은 사람 두 번째는 exists", async () => {
  const { fake, db } = makeFake();
  const base = baseOf(db);
  assert.equal(await recordReferralOnSignUp(base), "recorded");
  assert.deepEqual(fake.rows.get("B"), { id: "R-B", inviterUserId: "A", code: CODE, grantedAt: null });
  assert.equal(await recordReferralOnSignUp(base), "exists");
});

test("대기가 있으면 양쪽에 주고 granted 로 적는다", async () => {
  const { fake, db, charge } = makeFake();
  await recordReferralOnSignUp(baseOf(db));
  assert.equal(await grantPendingReferral(db, charge, "B"), "granted");
  assert.deepEqual(fake.charges.map((c) => [c.userId, c.amount, c.paymentId, c.source]), [
    ["B", REFERRAL_INVITEE_STARS, "referral_invitee:B", "referral_invitee"],
    ["A", REFERRAL_INVITER_STARS, "referral_inviter:R-B", "referral_inviter"],
  ]);
  assert.ok(fake.rows.get("B")!.grantedAt);
  assert.equal(await grantPendingReferral(db, charge, "B"), "already");
  assert.equal(fake.charges.length, 2);
});

test("초대한 사람 키에 친구 회원 id 가 들어가지 않는다", async () => {
  const { fake, db, charge } = makeFake();
  await recordReferralOnSignUp(baseOf(db));
  await grantPendingReferral(db, charge, "B");
  const inviter = fake.charges.find((c) => c.source === "referral_inviter")!;
  assert.equal(inviter.paymentId, "referral_inviter:R-B");
  assert.ok(!inviter.paymentId.includes(":B"));
});

test("대기가 없으면 none, 별도 없음", async () => {
  const { fake, db, charge } = makeFake();
  assert.equal(await grantPendingReferral(db, charge, "C"), "none");
  assert.equal(fake.charges.length, 0);
});

test("초대한 사람이 없으면 친구 몫만 준다", async () => {
  const { fake, db, charge } = makeFake();
  fake.rows.set("B", { id: "R-B", inviterUserId: null, code: CODE, grantedAt: null });
  assert.equal(await grantPendingReferral(db, charge, "B"), "granted");
  assert.deepEqual(fake.charges.map((c) => c.userId), ["B"]);
});

test("지급이 실패하면 throw 하고 granted 로 적지 않는다 — 다시 부르면 마저 준다", async () => {
  const { fake, db, charge } = makeFake();
  await recordReferralOnSignUp(baseOf(db));
  fake.failCharge = "referral_inviter:R-B";
  await assert.rejects(grantPendingReferral(db, charge, "B"), (e: Error) => {
    assert.ok(e.message.includes("charge failed") && !e.message.includes("B"));
    return true;
  });
  assert.equal(fake.rows.get("B")!.grantedAt, null);
  fake.failCharge = undefined;
  assert.equal(await grantPendingReferral(db, charge, "B"), "granted");
  assert.equal(fake.charges.filter((c) => c.userId === "B").length, 1);
  assert.equal(fake.charges.filter((c) => c.userId === "A").length, 1);
});

test("코드는 한 번 만들면 그대로, 겹치면 다시 뽑는다", async () => {
  const { fake, db } = makeFake();
  const seq = ["aaaaaaaa", "cccccccc"]; // 첫 값은 A 가 이미 씀
  assert.equal(await getOrCreateReferralCode(db, "Y", () => seq.shift()!), "cccccccc");
  assert.equal(await getOrCreateReferralCode(db, "Y", () => "dddddddd"), "cccccccc");
  assert.equal(fake.codes.get("Y"), "cccccccc");
});

test("코드가 계속 겹치면 5번 뒤 throw", async () => {
  const { db } = makeFake();
  await assert.rejects(getOrCreateReferralCode(db, "Y", () => "aaaaaaaa"));
});

test("동시에 만들어 taken 이면 이미 생긴 코드를 돌려준다", async () => {
  const { fake, db } = makeFake();
  const orig = db.insertCode;
  db.insertCode = async (u, c) => {
    fake.codes.set(u, "eeeeeeee"); // 다른 요청이 먼저 만들었다
    return orig(u, c);
  };
  assert.equal(await getOrCreateReferralCode(db, "Y", () => "ffffffff"), "eeeeeeee");
});

test("inviteView", async () => {
  const { db, charge } = makeFake();
  assert.deepEqual(await inviteView(db, "BAD!", null), { codeValid: false, viewer: "guest", invited: "none" });
  assert.deepEqual(await inviteView(db, "zzzzzzzz", null), { codeValid: false, viewer: "guest", invited: "none" });
  assert.deepEqual(await inviteView(db, CODE, null), { codeValid: true, viewer: "guest", invited: "none" });
  assert.deepEqual(await inviteView(db, CODE, "B"), { codeValid: true, viewer: "member", invited: "none" });
  await recordReferralOnSignUp(baseOf(db));
  assert.deepEqual(await inviteView(db, CODE, "B"), { codeValid: true, viewer: "member", invited: "pending" });
  assert.deepEqual(await inviteView(db, CODE, null), { codeValid: true, viewer: "guest", invited: "none" });
  await grantPendingReferral(db, charge, "B");
  assert.deepEqual(await inviteView(db, CODE, "B"), { codeValid: true, viewer: "member", invited: "granted" });
  // 내 링크를 내가 연 경우
  assert.deepEqual(await inviteView(db, CODE, "A"), { codeValid: true, viewer: "self", invited: "none" });
});

test("inviteViewAfterConsent — 본인 링크는 지급을 시도하지 않는다", async () => {
  const { db, charge } = makeFake();
  const v = await inviteViewAfterConsent(db, charge, CODE, "A", async () => assert.fail("no consent check"), () => assert.fail("no error"));
  assert.deepEqual(v, { codeValid: true, viewer: "self", invited: "none" });
});

test("inviteViewAfterConsent — 동의 완료한 대기 회원이면 지급하고 granted", async () => {
  const { fake, db, charge } = makeFake();
  await recordReferralOnSignUp(baseOf(db));
  const v = await inviteViewAfterConsent(db, charge, CODE, "B", async () => true, () => assert.fail("no error"));
  assert.deepEqual(v, { codeValid: true, viewer: "member", invited: "granted" });
  assert.equal(fake.charges.length, 2);
});

test("inviteViewAfterConsent — 동의가 덜 됐으면 대기 그대로, 지급 없음", async () => {
  const { fake, db, charge } = makeFake();
  await recordReferralOnSignUp(baseOf(db));
  const v = await inviteViewAfterConsent(db, charge, CODE, "B", async () => false, () => assert.fail("no error"));
  assert.equal(v.invited, "pending");
  assert.equal(fake.charges.length, 0);
});

test("inviteViewAfterConsent — 지급 실패는 onGrantError 한 번, 대기 그대로", async () => {
  const { fake, db, charge } = makeFake();
  await recordReferralOnSignUp(baseOf(db));
  fake.failCharge = "referral_invitee:B";
  let errs = 0;
  const v = await inviteViewAfterConsent(db, charge, CODE, "B", async () => true, () => {
    errs++;
  });
  assert.equal(errs, 1);
  assert.equal(v.invited, "pending");
  assert.equal(fake.rows.get("B")!.grantedAt, null);
});

test("inviteViewAfterConsent — 비회원이면 consentComplete 를 부르지 않는다", async () => {
  const { db, charge } = makeFake();
  const v = await inviteViewAfterConsent(db, charge, CODE, null, async () => {
    assert.fail("called");
  }, () => {});
  assert.deepEqual(v, { codeValid: true, viewer: "guest", invited: "none" });
});

test("초대 쿠키 값 — 유효한 비회원만 코드, 나머지는 null", () => {
  assert.equal(referralCookieValue({ codeValid: true, viewer: "guest", invited: "none" }, CODE), CODE);
  assert.equal(referralCookieValue({ codeValid: false, viewer: "guest", invited: "none" }, CODE), null);
  assert.equal(referralCookieValue({ codeValid: true, viewer: "guest", invited: "none" }, "zz"), null);
  assert.equal(referralCookieValue({ codeValid: true, viewer: "member", invited: "none" }, CODE), null);
  assert.equal(referralCookieValue({ codeValid: true, viewer: "self", invited: "none" }, CODE), null);
});
