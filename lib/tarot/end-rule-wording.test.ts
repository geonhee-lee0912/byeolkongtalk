// 계약: 타로 별콩이는 [END] 를 세 경우에만 붙인다(설문·대화 대조 12-14 — 손님이 아직 이야기 중인데 별콩이가 먼저 닫은 사례).
// 페르소나가 이름으로 가리키는 서버 지시(마무리 단계·마무리 의무)의 제목이 바뀌면 규칙이 허공을 가리키게 되니 같이 잠근다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTarotSystemMessage } from "../claude.ts";

const ctx = {
  spreadType: "two_card" as const,
  spreadCategory: "love" as const,
  concernText: "그 사람이 다시 연락할까?",
  drawnCards: [
    { position: 0, label: "상황", card_id: 1, direction: "upright" as const },
    { position: 1, label: "조언", card_id: 2, direction: "upright" as const },
  ],
  assistantTurnsSoFar: 1,
  cumulativeAssistantChars: 800,
};

test("페르소나에 [END] 세 경우 규칙이 있다", () => {
  const p = buildTarotSystemMessage(ctx).staticPart;
  assert.ok(p.includes("[END]는 세 경우에만 붙여"));
  assert.ok(p.includes("마무리 단계·마무리 의무"));
});

test("규칙이 가리키는 서버 지시 제목이 그대로 있다", () => {
  const natural = buildTarotSystemMessage({ ...ctx, assistantTurnsSoFar: 5, cumulativeAssistantChars: 4000 }).dynamicPart;
  assert.ok(natural.includes("## 마무리 단계"), "자연 마무리선");
  const forced = buildTarotSystemMessage({ ...ctx, forceEnd: true }).dynamicPart;
  assert.ok(forced.includes("## ⚠️ 마무리 의무"), "마무리 버튼");
});
