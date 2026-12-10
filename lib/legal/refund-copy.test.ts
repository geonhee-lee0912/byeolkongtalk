import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

test("환불정책: 위법 소지 문구가 없다", () => {
  const s = read("app/refund/page.tsx");
  for (const banned of ["부분 환불은 불가", "자동 소멸", "1년 이내로 제한", "환불받을 계좌 정보", "결제일로부터 7일이 지난 경우"]) {
    assert.ok(!s.includes(banned), banned);
  }
});
test("환불정책: 필수 문구가 있다", () => {
  const s = read("app/refund/page.tsx");
  for (const must of ["수수료 없이", "결제일부터 5년", "환불한 비율만큼", "1:1 문의", "Apple", "oneulcard@gmail.com", "0502-1924-6473"]) {
    assert.ok(s.includes(must), must);
  }
});
test("환불정책: 선물받은 유상 별 예외는 제2조 3호와 양도 항목이 같은 문구를 쓴다", () => {
  const s = read("app/refund/page.tsx").replace(/\s+/g, " ");
  assert.equal(s.split("선물 기능으로 받은 유상 별").length - 1, 2);
});

test("상점·충전 시트: 결제 전 철회 안내", () => {
  const shop = read("app/shop/page.tsx");
  assert.ok(!shop.includes("최대 1년 동안 쓸 수 있어"));
  for (const f of ["app/shop/page.tsx", "components/upsell/RechargeSheet.tsx"]) {
    const s = read(f);
    for (const must of ["7일 안", "수수료 없이", "쓴 별", "보너스", "/refund"]) assert.ok(s.includes(must), `${f}: ${must}`);
  }
});
