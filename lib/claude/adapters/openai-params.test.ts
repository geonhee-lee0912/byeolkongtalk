// lib/claude/adapters/openai-params.test.ts
// OpenAI response_format 조립 헬퍼 유닛 — responseFormat 유무에 따른 파라미터 분기.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { openaiResponseFormat, openaiSystemContent } from "./openai.ts";

describe("openaiResponseFormat", () => {
  it("responseFormat 없으면 빈 객체(=create 파라미터에 response_format 미주입)", () => {
    assert.deepEqual(openaiResponseFormat(undefined), {});
  });
  it("responseFormat 있으면 json_schema strict 로 감싼다", () => {
    const schema = { type: "object", additionalProperties: false, properties: {}, required: [] };
    const out = openaiResponseFormat({ name: "x_report", schema });
    assert.deepEqual(out, {
      response_format: {
        type: "json_schema",
        json_schema: { name: "x_report", strict: true, schema },
      },
    });
  });
});

describe("openaiSystemContent", () => {
  it("정적 블록 끝에만 명시 캐시 지점 — 동적이 턴마다 바뀌어도 정적은 캐시에 걸린다", () => {
    assert.deepEqual(openaiSystemContent("정적", "동적"), [
      { type: "text", text: "정적", prompt_cache_breakpoint: { mode: "explicit" } },
      { type: "text", text: "\n\n---\n\n동적" },
    ]);
  });
  it("🔴 블록을 이어 붙이면 예전 문자열 그대로다 — 모델이 보는 글이 바뀌지 않는다", () => {
    const joined = openaiSystemContent("정적", "동적").map((b) => b.text).join("");
    assert.equal(joined, "정적\n\n---\n\n동적");
  });
  it("동적이 비면 정적 블록 하나만(빈 구분선을 붙이지 않는다)", () => {
    assert.deepEqual(openaiSystemContent("정적", ""), [
      { type: "text", text: "정적", prompt_cache_breakpoint: { mode: "explicit" } },
    ]);
  });
});
