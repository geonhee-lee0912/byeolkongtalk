// 계약: 시기 답은 폭을 일의 크기에 맞추고, 넓히지도 하루를 찍지도 않는다(설문·대화 대조 12-14 — "몇 주에서 몇 달" 불만과 날짜를 찍은 답이 둘 다 있었다).
// 코어 규칙이라 타로·사주 양쪽 프롬프트에 실려야 한다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTarotSystemMessage } from "./claude.ts";

const tarot = buildTarotSystemMessage({
  spreadType: "two_card",
  spreadCategory: "love",
  concernText: "연락 언제 올까?",
  drawnCards: [
    { position: 0, label: "상황", card_id: 1, direction: "upright" },
    { position: 1, label: "조언", card_id: 2, direction: "upright" },
  ],
  assistantTurnsSoFar: 0,
  cumulativeAssistantChars: 0,
}).staticPart;

test("시기 답 폭 규칙이 프롬프트에 실린다 — 넓히지도, 날짜를 찍지도 않는다", () => {
  assert.ok(tarot.includes("폭은 일의 크기에 맞춰"));
  assert.ok(tarot.includes("특정 날짜·요일을 찍지도 마"));
  assert.ok(tarot.includes("세션 정보에 오늘 날짜가 있으면 그 날을 기준으로 세"));
});

test("무거운 쪽 답도 결론은 또렷하게 — 완곡함은 말투로만, 출구는 그대로", () => {
  assert.ok(tarot.includes("완곡함은 말투로만 — 결론은 흐리지 마"));
  assert.ok(tarot.includes("결론 자리에 \"가능성은 남아 있어\""));
  assert.ok(tarot.includes("불안을 자극하는 협박은 어떤 경우에도 금지"), "협박 금지는 그대로");
});

test("반박 — 새 사실은 반영하고, 사실 없는 반대·바람엔 결론을 지킨다", () => {
  assert.ok(tarot.includes("사실 없이 \"아닌 것 같은데\"·\"~였으면 좋겠어\"만 왔으면 판이 보여 준 결론은 지키고"));
  assert.ok(tarot.includes("내가 하지 않은 말을 했다고 인정하지 마"));
  assert.ok(tarot.includes("유저가 \"아닌데?\" 하면 바로 고쳐 읽어"), "훅 고쳐 읽기는 그대로");
});
