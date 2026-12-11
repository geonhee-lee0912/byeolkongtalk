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

// 타로·사주 상담 공유 이미지는 상담 결과 공유를 닫으며(12-11) AI가 쓴 한마디 없이 사이트 기본 그림만 낸다 — 'AI 생성' 표기가 쓸 데가 없다.
// AI 글이 다시 들어가면 이 잠금을 'AI 생성' 표기 검사로 되돌릴 것
test("AI 고지: 상담 공유 이미지에는 AI가 쓴 글이 없다(사이트 기본 그림)", () => {
  for (const f of ["app/api/og/tarot/[readingId]/route.tsx", "app/api/og/saju/[readingId]/route.tsx"]) {
    assert.ok(read(f).includes("return OpengraphImage();"), f);
    assert.ok(!read(f).includes("messages"), f);
  }
});

test("AI 고지: 우리 사이 상담·이어 묻기 채팅에도 한 줄", () => {
  for (const f of ["components/relationship/ThreadChat.tsx", "components/continuation/ContinuationModal.tsx"]) {
    assert.ok(read(f).includes("별콩이의 답은 생성형 AI가 만들어"), f);
  }
});
