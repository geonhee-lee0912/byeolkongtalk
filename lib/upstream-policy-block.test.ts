// 모델 회사 안전 검사 차단 — 손으로 지은 에러 모양이 아니라 실제 openai SDK 에 운영과 같은 스트림을 먹여 던져진 실물로 잠근다
// (lib/upstream-error.ts 의 교훈: 지어낸 모양만 잡히고 실물은 한 번도 안 잡힌 적이 있다).
// 운영 2026-12-19 /api/consultations/tarot/chat: 답이 나가던 중 아래 메시지로 끊겼고 error 로 남았다.
import { test } from "node:test";
import assert from "node:assert/strict";
import OpenAI from "openai";
import { isRetryableUpstreamError, isUpstreamPolicyBlock } from "./upstream-error.ts";
import { errorLogEntry, UPSTREAM_POLICY_BLOCK_PREFIX } from "./logger.ts";
import { openaiAdapter } from "./claude/adapters/openai.ts";

const PROD_MESSAGE =
  "Invalid prompt: your prompt was flagged as potentially violating our usage policy. Please try again with a different prompt: https://platform.openai.com/docs/guides/reasoning#advice-on-prompting";

/** 글 한 조각을 보낸 뒤 error 이벤트로 끊는 스트림을 실제 SDK 로 읽어 던져진 에러를 돌려준다 */
async function policyBlockFromRealSdk(error: Record<string, unknown>): Promise<unknown> {
  const chunk = { id: "c", object: "chat.completion.chunk", created: 1, model: "m", choices: [{ index: 0, delta: { content: "별콩이" }, finish_reason: null }] };
  const body = `data: ${JSON.stringify(chunk)}\n\ndata: ${JSON.stringify({ error })}\n\n`;
  const client = new OpenAI({
    apiKey: "test",
    fetch: async () => new Response(body, { headers: { "content-type": "text/event-stream" } }),
  });
  const stream = await client.chat.completions.create({ model: "m", messages: [{ role: "user", content: "x" }], stream: true });
  const got: string[] = [];
  try {
    for await (const c of stream) got.push(c.choices[0]?.delta?.content ?? "");
  } catch (e) {
    assert.deepEqual(got, ["별콩이"], "글이 먼저 나간 뒤 끊겨야 운영과 같은 모양이다");
    return e;
  }
  throw new Error("스트림이 끊기지 않았다");
}

const blocked = () =>
  policyBlockFromRealSdk({ message: PROD_MESSAGE, type: "invalid_request_error", param: null, code: "invalid_prompt" });

test("실제 SDK 가 던진 안전 검사 차단을 알아본다 — 메시지는 운영에 찍힌 그대로", async () => {
  const err = await blocked();
  assert.equal((err as Error).message, PROD_MESSAGE);
  assert.equal(isUpstreamPolicyBlock(err), true);
});

test("code 가 빠진 모양도 메시지 머리로 알아본다", async () => {
  const err = await policyBlockFromRealSdk({ message: PROD_MESSAGE, type: "invalid_request_error" });
  assert.equal(isUpstreamPolicyBlock(err), true);
});

test("안전 검사 차단은 에러가 아니라 이름표 붙은 주의로 남긴다", async () => {
  const entry = errorLogEntry(await blocked());
  assert.equal(entry.level, "warn");
  assert.equal(entry.message, `${UPSTREAM_POLICY_BLOCK_PREFIX}${PROD_MESSAGE}`);
  assert.equal(UPSTREAM_POLICY_BLOCK_PREFIX.slice(0, -1).length, 22, "빈도 SQL 의 left(message, 22) 와 맞아야 한다");
});

test("안전 검사 차단은 다시 시도하지 않는다 — 같은 대화를 바로 또 보내도 같은 판정일 수 있다", async () => {
  const err = await blocked();
  assert.equal(openaiAdapter.isRetryableError(err), false);
  assert.equal(isRetryableUpstreamError(err), false);
});

test("다른 에러는 그대로 error — 이름표도 안 붙는다", async () => {
  const other = await policyBlockFromRealSdk({ message: "The server had an error while processing your request.", type: "server_error" });
  assert.equal(isUpstreamPolicyBlock(other), false);
  assert.deepEqual(
    [errorLogEntry(other).level, errorLogEntry(new Error("empty_assistant_stream")).level, errorLogEntry("문자열").level],
    ["error", "error", "error"],
  );
  assert.equal(errorLogEntry(new Error("empty_assistant_stream")).message, "empty_assistant_stream");
  assert.equal(isUpstreamPolicyBlock(null), false);
  assert.equal(isUpstreamPolicyBlock({ message: "prompt was Invalid prompt:" }), false);
});
