// 계약: '카드 한 장 더' 후보 턴의 마무리 낮추기(capTurnCloseForClarifierOffer)가 타로 대화 라우트의
// 프롬프트(buildTarotSystemMessage 의 turnSignals)와 저장본(messages.turn_close) 둘 다에 같은 값으로 걸려 있다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync("app/api/consultations/tarot/chat/route.ts", "utf8").replace(/\r\n/g, "\n");

test("타로 — 후보 판정 뒤에 turnSignals 를 낮춘 값으로 만든다", () => {
  assert.match(route, /turnClose: capTurnCloseForClarifierOffer\(signalsBeforeOffer\.turnClose, clarifierCandidate\)/);
  const candidateAt = route.indexOf("const clarifierCandidate = isClarifierCandidate(");
  const signalsAt = route.indexOf("const turnSignals = {");
  assert.ok(candidateAt > 0 && signalsAt > candidateAt, "turnSignals 는 후보 판정 다음에 정해져야 한다");
});

test("타로 — 프롬프트와 저장본이 같은 turnSignals 를 쓴다", () => {
  assert.match(route, /buildTarotSystemMessage\(\{[\s\S]*?\n    turnSignals,\n/);
  assert.match(route, /turn_close: turnSignals\.turnClose \?\? null/);
});
