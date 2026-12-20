import { test } from "node:test";
import assert from "node:assert/strict";
import { CARDS, resolveAudience, visibleCards, type Audience } from "./hero-cards.ts";
import { safeNextPath } from "../../lib/safe-internal-path.ts";
import { REFERRAL_INVITEE_STARS, REFERRAL_INVITER_STARS, WELCOME_BONUS_STARS } from "../../lib/constants.ts";

test("resolveAudience — 비로그인은 anon (이력 무관)", () => {
  assert.equal(resolveAudience(false, null), "anon");
  assert.equal(resolveAudience(false, true), "anon");
});

test("resolveAudience — 로그인+이력판정불가는 null(로딩 기본)", () => {
  assert.equal(resolveAudience(true, null), null);
});

test("resolveAudience — 로그인+이력0은 new, 이력있으면 returning", () => {
  assert.equal(resolveAudience(true, false), "new");
  assert.equal(resolveAudience(true, true), "returning");
});

test("visibleCards(null) — 로딩 중엔 전체", () => {
  assert.equal(visibleCards(null, new Date("2026-06-15T00:00:00Z")).length, CARDS.length);
});

// 2026-11-21 우리 사이·연애 시뮬 서비스 종료로 "sim" 카드를 뺐다 — 발견 3장 → 2장, 전체 5장 → 4장.
// 2026-12-20 친구 초대 장을 모든 관객 맨 앞에(계절 장보다도 앞) — 운영자: 비로그인에게도.
test("visibleCards(anon) — charge·survey 숨김, 초대 장 첫", () => {
  const ids = visibleCards("anon", new Date("2026-06-15T00:00:00Z")).map((c) => c.id);
  assert.deepEqual(ids, ["invite", "intro", "gonghap"]);
});

test("visibleCards(new) — 전체 5장", () => {
  assert.equal(visibleCards("new", new Date("2026-06-15T00:00:00Z")).length, 5);
});

test("visibleCards(returning) — intro 숨김", () => {
  const ids = visibleCards("returning", new Date("2026-06-15T00:00:00Z")).map((c) => c.id);
  assert.deepEqual(ids, ["invite", "charge", "gonghap", "survey"]);
});

test("친구 초대 장 — 회원은 마이 탭 초대 칸으로, 비로그인은 로그인 뒤 그 칸으로", () => {
  const june = new Date("2026-06-15T00:00:00Z");
  for (const a of ["new", "returning", null] as (Audience | null)[]) {
    const card = visibleCards(a, june).find((c) => c.id === "invite");
    assert.equal(card?.href, "/mypage#invite", String(a));
  }
  const anon = visibleCards("anon", june).find((c) => c.id === "invite");
  assert.ok(anon);
  const u = new URL(anon.href, "https://x.invalid");
  assert.equal(u.pathname, "/login");
  // 로그인 화면·카카오 콜백이 쓰는 검사기를 그대로 통과해야 돌아온다(해시까지)
  assert.equal(safeNextPath(u.searchParams.get("next")), "/mypage#invite");
});

test("친구 초대 장 — 별 개수는 설정값에서(개수를 바꾸면 배너도 같이)", () => {
  const card = CARDS.find((c) => c.id === "invite");
  assert.ok(card);
  assert.equal(card.title, `친구 초대하면 별 ${REFERRAL_INVITER_STARS}개`);
  assert.equal(card.desc, `가입한 친구도 별 ${WELCOME_BONUS_STARS + REFERRAL_INVITEE_STARS}개를 받아요`);
  assert.equal(card.cta, "초대하기");
  assert.equal(card.img, "/carousel/invite.webp");
});

test("종료한 서비스(우리 사이·연애 시뮬)로 가는 카드가 없다", () => {
  for (const c of CARDS) assert.ok(!c.href.startsWith("/relationship"), `${c.id} → ${c.href}`);
});

// 12-20 운영자: 친구 초대 장을 계절 장보다도 앞 — 12·1월엔 초대 → 2027 사주 → 나머지
test("seasonal_banner_second_in_dec_jan_after_invite", () => {
  const dec = new Date("2026-12-15T00:00:00Z");
  const expected = {
    id: "year_saju",
    title: "2027년, 나 어떻게 될까",
    desc: "사주로 미리 보는 내 한 해",
    cta: "미리 보기",
    href: "/fortune?chip=year",
    img: "/fortune/card/saju_2027.webp",
  };
  for (const a of ["anon", "new", "returning", null] as (Audience | null)[]) {
    const cards = visibleCards(a, dec);
    assert.equal(cards[0].id, "invite", String(a));
    const { audiences, ...rest } = cards[1];
    assert.deepEqual(rest, expected, String(a));
    assert.ok(audiences.length === 3);
  }
  assert.deepEqual(visibleCards("anon", new Date("2027-01-10T00:00:00Z")).slice(0, 2).map((c) => c.id), ["invite", "year_saju"]);
  const feb = new Date("2027-02-15T00:00:00Z");
  assert.ok(!visibleCards("anon", feb).some((c) => c.id === "year_saju"));
  // 그림(saju_2027)과 글이 2027년 판이라 다음 해 12·1월엔 다시 서지 않는다
  for (const later of ["2027-12-15T00:00:00Z", "2028-01-10T00:00:00Z"]) {
    assert.ok(!visibleCards("anon", new Date(later)).some((c) => c.id === "year_saju"), later);
  }
  assert.deepEqual(visibleCards("anon", dec).map((c) => c.id), ["invite", "year_saju", "intro", "gonghap"]);
  assert.deepEqual(visibleCards("returning", dec).map((c) => c.id), ["invite", "year_saju", "charge", "gonghap", "survey"]);
  assert.deepEqual(visibleCards(null, dec).map((c) => c.id), ["invite", "year_saju", "intro", "charge", "gonghap", "survey"]);
});

test("visibleCards — 날짜가 아직 없으면(마운트 전) 계절 장 없이", () => {
  assert.deepEqual(visibleCards("anon", null).map((c) => c.id), ["invite", "intro", "gonghap"]);
});
