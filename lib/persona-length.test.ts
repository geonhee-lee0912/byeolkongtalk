// 계약: 코어 답 길이 규칙(2026-12-14) — 옛 '100~300자·짧으면 2~3문장'은 실제 답(운영 실측)과 어긋나,
// 모델이 규칙을 더 잘 지킬수록 "짧다"가 늘 위험이 있었다. 실제 길이에 맞춘 문구가 타로·사주톡 양쪽에 실린다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildTarotSystemMessage } from "./claude.ts";

const NEW = "기본 300~500자(4~6문장). 유저 말이 짧으면 그 아래쪽(3~4문장), 길게 털어놓으면 위쪽까지";

test("코어 길이 규칙 — 실제 답 길이에 맞춘 문구, 옛 범위는 없다", () => {
  const core = readFileSync(new URL("../data/persona/byeolkong_core.md", import.meta.url), "utf8");
  assert.ok(core.includes(NEW));
  assert.ok(core.includes("유저가 짧게 해 달라고 하면 그게 먼저야"), "손님 요청이 길이 규칙보다 먼저");
  assert.ok(!core.includes("100~300자"), "옛 범위가 남으면 두 규칙이 부딪힌다");
  assert.ok(!core.includes("유저가 짧으면 2~3문장"));
});

test("타로 시스템 메시지(정적 부분)에 새 길이 규칙이 실린다", () => {
  const p = buildTarotSystemMessage({
    spreadType: "two_card",
    spreadCategory: "love",
    concernText: "그 사람이 다시 연락할까?",
    drawnCards: [
      { position: 0, label: "상황", card_id: 1, direction: "upright" },
      { position: 1, label: "조언", card_id: 2, direction: "upright" },
    ],
    assistantTurnsSoFar: 2,
    cumulativeAssistantChars: 1500,
  }).staticPart;
  assert.ok(p.includes(NEW));
});
