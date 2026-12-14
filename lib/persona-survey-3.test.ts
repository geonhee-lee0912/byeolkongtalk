// 계약: 설문·대화 대조 수정 3(12-14) — 마무리선 뒤 되풀이 · 여러 질문 · 슬픈 말 뒤 '한 장 더' · 상대를 위험인물로 몰기.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTarotSystemMessage } from "./claude.ts";

const NO_REPEAT_HEAD = "## 이번 턴: 앞에서 한 말 되풀이 금지";
const base = {
  spreadType: "two_card" as const,
  spreadCategory: "love" as const,
  concernText: "그 사람이 다시 연락할까?",
  drawnCards: [
    { position: 0, label: "상황", card_id: 1, direction: "upright" as const },
    { position: 1, label: "조언", card_id: 2, direction: "upright" as const },
  ],
  assistantTurnsSoFar: 5, // 다음 = 6번째 = 자연 마무리선
  cumulativeAssistantChars: 4000,
};
const dyn = (c: Parameters<typeof buildTarotSystemMessage>[0]) => buildTarotSystemMessage(c).dynamicPart;

test("마무리선 뒤 '대화 열어 두기' 턴에도 되풀이 금지가 붙는다 — 손님 질문에 답하는 턴이라", () => {
  const d = dyn({ ...base, keepOpen: true });
  assert.ok(d.includes("## 대화 열어 두기"), "픽스처가 열어 두기 턴이어야 한다");
  assert.ok(d.includes(NO_REPEAT_HEAD));
});

test("실제로 닫는 턴엔 되풀이 금지 블록 대신 '정리는 한 줄로' — 위기 턴엔 둘 다 없다", () => {
  const closing = "정리할 땐 앞에서 자세히 한 조언·문자 초안을 다시 풀지 말고 한 줄로만 묶어";
  for (const [name, c] of [
    ["자연 마무리선", { ...base, keepOpen: false }],
    ["마무리 버튼", { ...base, forceEnd: true }],
  ] as const) {
    const d = dyn(c);
    assert.ok(!d.includes(NO_REPEAT_HEAD), `${name}: 닫는 턴엔 블록 없음`);
    assert.ok(d.includes(closing), `${name}: 정리 한 줄 규칙`);
  }
  const reopen = dyn({ ...base, clarifierReopenTurn: true });
  assert.ok(reopen.includes("## 대화 열어 두기") && !reopen.includes(NO_REPEAT_HEAD), "카드 한 장 더 산 뒤 재개 턴은 새 카드 풀이가 짧아지지 않게 뺀다");
  const crisis = dyn({ ...base, keepOpen: true, crisisActive: true });
  assert.ok(!crisis.includes(NO_REPEAT_HEAD), "위기 턴은 안전 안내를 다시 짚는다");
});

test("'한 장 더' 제안 판단 — 슬픈 말 직후엔 제안하지 않는다", () => {
  const d = dyn({ ...base, assistantTurnsSoFar: 2, cumulativeAssistantChars: 1500, clarifierCandidate: true });
  assert.ok(d.includes("'카드 한 장 더' 제안 판단"));
  assert.ok(d.includes("손님이 방금 아픈 소식·슬픔·눈물을 꺼냈으면 이번 턴엔 제안하지 마"));
});

test("코어 §티키타카 — 여러 질문은 하나씩 다 답, 실제 위협 없으면 상대를 위험인물로 몰지 않는다", () => {
  const p = buildTarotSystemMessage(base).staticPart;
  assert.ok(p.includes("한 메시지에 질문이 여럿이면 하나도 빠뜨리지 마"));
  assert.ok(p.includes("자기 마음이 두렵다는 거면 상대를 위험한 사람으로 몰지 말고"), "몰지 말기는 자기 마음이 두려울 때만");
  assert.ok(p.includes("상대가 무섭다고 하면 그 말을 믿어"));
  assert.ok(p.includes("폰 검사·연락 감시·친구를 못 만나게 하기 같은 통제도 위협이야"), "통제·감시도 위협");
});
