import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) =>
  readFileSync(new URL(`../../${p}`, import.meta.url), "utf8").replace(/\s+/g, " ");

test("환불정책: 위법 소지 문구가 없다", () => {
  const s = read("app/refund/page.tsx");
  for (const banned of ["부분 환불은 불가", "자동 소멸", "1년 이내로 제한", "환불받을 계좌 정보", "결제일로부터 7일이 지난 경우", "앱 결제 환불 불가"]) {
    assert.ok(!s.includes(banned), banned);
  }
});
test("환불정책: 필수 문구가 있다", () => {
  const s = read("app/refund/page.tsx");
  for (const must of ["수수료 없이", "결제일부터 5년", "환불한 비율만큼", "1:1 문의", "Apple App Store·Google Play", "oneulcard@gmail.com", "0502-1924-6473"]) {
    assert.ok(s.includes(must), must);
  }
});
test("환불정책: 선물받은 유상 별 예외는 제2조 3호와 양도 항목이 같은 문구를 쓴다", () => {
  const s = read("app/refund/page.tsx");
  assert.equal(s.split("선물 기능으로 받은 유상 별").length - 1, 2);
});
test("환불정책: 개정 배너는 한 문자열로 렌더한다(공백 유실 방지)", () => {
  const s = read("app/refund/page.tsx");
  assert.ok(s.includes("} 개정 —"), "배너 문자열");
  assert.ok(!s.includes('"2026년 "'), "하드코딩 연도");
});

test("이용약관: 별 유효기간·환급 문구", () => {
  const s = read("components/legal/TermsBody.tsx");
  for (const banned of ["자동 소멸", "1년 이내로 제한", "현금으로 환급되지"]) {
    assert.ok(!s.includes(banned), banned);
  }
  assert.ok(s.includes("결제일부터 5년"));
});

test("상점·충전 시트: 결제 전 철회 안내", () => {
  const shop = read("app/shop/page.tsx");
  assert.ok(!shop.includes("최대 1년 동안 쓸 수 있어"));
  for (const f of ["app/shop/page.tsx", "components/upsell/RechargeSheet.tsx"]) {
    const s = read(f);
    for (const banned of ["앱 결제 환불 불가", "같은 비율만큼 돌려받아"]) assert.ok(!s.includes(banned), `${f}: ${banned}`);
    for (const must of ["7일 안", "수수료 없이", "상담·운세에 쓴 별은 취소가 안 돼", "환불한 비율만큼 회수돼", "유료 별은 수수료 없이 환불돼", "Google Play에서 환불"]) {
      assert.ok(s.includes(must), `${f}: ${must}`);
    }
  }
  assert.ok(read("components/upsell/RechargeSheet.tsx").includes("/refund"));
});
