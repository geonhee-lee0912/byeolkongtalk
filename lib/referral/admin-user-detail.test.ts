// 어드민 회원 상세의 초대 칸 — 원본 행을 한 번 받아 앱에서 더하면 Supabase Max rows 에 조용히 잘린다(AGENTS.md 어드민 집계).
// 서버 컴포넌트라 유닛으로 못 돌려 소스 계약으로 잠근다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../../app/admin/users/[id]/page.tsx", import.meta.url), "utf8");

test("보너스 한꺼번 조회엔 사람당 한 줄인 것만 — 초대한 사람 몫(횟수 제한 없음)은 넣지 않는다", () => {
  const m = src.match(/\.in\("source",\s*\[([^\]]*)\]\)/);
  assert.ok(m, "보너스 조회(.in source)가 있어야 한다");
  assert.doesNotMatch(m[1], /referral_inviter/);
  assert.match(m[1], /welcome_bonus/);
});

test("초대한 수는 서버가 센 수(count exact, head) — 행을 받아 세거나 더하지 않는다", () => {
  assert.match(
    src,
    /\.select\("id",\s*\{\s*count:\s*"exact",\s*head:\s*true\s*\}\)[\s\S]{0,120}\.eq\("source",\s*"referral_inviter"\)/,
  );
  assert.doesNotMatch(src, /\.filter\(\(t\) => t\.source === "referral_inviter"\)/);
});
