// 계약: 위기 대화에서 핫라인을 매 턴 되풀이하지 않는다(설문·대화 대조 12-14 — 손님이 "걱정 하지마"라고 한 뒤에도 번호가 거푸 나왔다).
// 줄이는 건 되풀이뿐 — 종료 금지와 첫 안내는 그대로여야 한다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTarotSystemMessage } from "./claude.ts";

const ctx = {
  spreadType: "two_card" as const,
  spreadCategory: "love" as const,
  concernText: "그 사람이 다시 연락할까?",
  drawnCards: [
    { position: 0, label: "상황", card_id: 1, direction: "upright" as const },
    { position: 1, label: "조언", card_id: 2, direction: "upright" as const },
  ],
  assistantTurnsSoFar: 3,
  cumulativeAssistantChars: 2400,
  crisisActive: true,
};

test("코어 §위기 — 되풀이 금지(규칙 7)가 있고, 종료 금지·첫 안내는 남아 있다", () => {
  const p = buildTarotSystemMessage(ctx).staticPart;
  assert.ok(p.includes("7. **같은 안내를 매 턴 되풀이하지 마**"));
  assert.ok(p.includes("번호는 그 답을 받는 턴에 한 줄로 한 번만"));
  assert.ok(p.includes("아직 답이 없거나 새 위기 신호가 있으면 번호를 다시 분명히"), "답 없는 위기의 마무리 턴엔 번호를 준다");
  assert.ok(!p.includes("마무리 턴엔 번호를 다시 쓰지 말고"), "부딪히던 옛 끝 문장은 없다");
  assert.ok(p.includes("[END] 절대 금지"), "종료 금지는 그대로");
  assert.ok(p.includes("자살예방상담전화 109"), "첫 안내 문구는 그대로");
});

test("서버 위기 지시 — 매 턴 '한 번 더 얹어' 대신 아직 안 했거나 새 신호일 때만", () => {
  const d = buildTarotSystemMessage(ctx).dynamicPart;
  assert.ok(d.includes("위기 시그널 감지 — 종료 금지"));
  assert.ok(d.includes("매 턴 되풀이하지 말고 곁에 머물러(코어 §위기 규칙 7)"));
  assert.ok(!d.includes("한 번 더 자연스럽게 얹어"));
});
