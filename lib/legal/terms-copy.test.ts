import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) =>
  readFileSync(new URL(`../../${p}`, import.meta.url), "utf8").replace(/\s+/g, " ");

test("AI 고지: 타로·사주 채팅 화면 첫머리 한 줄", () => {
  for (const f of ["app/tarot/reading/page.tsx", "app/(consultations)/saju/reading/page.tsx"]) {
    assert.ok(read(f).includes("별콩이의 답은 생성형 AI가 만들어"), f);
  }
});

test("AI 고지: AI가 쓴 한마디가 들어가는 공유 이미지에 'AI 생성' 표기", () => {
  for (const f of ["app/api/og/tarot/[readingId]/route.tsx", "app/api/og/saju/[readingId]/route.tsx"]) {
    assert.ok(read(f).includes("AI 생성"), f);
  }
});

test("AI 고지: 우리 사이 상담·이어 묻기 채팅에도 한 줄", () => {
  for (const f of ["components/relationship/ThreadChat.tsx", "components/continuation/ContinuationModal.tsx"]) {
    assert.ok(read(f).includes("별콩이의 답은 생성형 AI가 만들어"), f);
  }
});
