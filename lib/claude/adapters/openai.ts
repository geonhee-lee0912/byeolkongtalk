// lib/claude/adapters/openai.ts
// OpenAI(GPT-5 계열) 어댑터 — "1회 순수 스트림"만 담당. 재시도·빈응답 가드·로깅은
// streamChat(lib/claude.ts) 래퍼가 소유한다(anthropic 어댑터와 동일 계약).
import OpenAI from "openai";
import { isTransientConnectionError } from "@/lib/upstream-error";
import type { ProviderAdapter, AdapterStreamArgs, StopReason } from "./types";
import type { Usage } from "@/lib/claude/pricing";

// ⚠️ lazy 초기화. parse.test.ts 는 lib/ 아래라 CI(node --import tsx --test)가 실행하고 이 모듈을
// import 한다. CI 엔 OPENAI_API_KEY 가 없어 모듈 로드 시 new OpenAI() 를 만들면 SDK 가 즉시 throw
// → CI red. 클라이언트는 stream() 이 실제 불릴 때(로컬 스모크/런타임, 키 존재)만 생성한다.
// (anthropic 어댑터는 CI 테스트가 import 하지 않아 모듈 최상단 생성이 안전했다 — 여긴 다르다.)
let _client: OpenAI | null = null;
function client(): OpenAI {
  return (_client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY }));
}

/** chat.completions 의 finish_reason 을 어댑터 계약의 StopReason 으로 정규화. */
export function mapOpenAIFinish(r: string | null | undefined): StopReason {
  if (r === "stop") return "end_turn";
  if (r === "length") return "max_tokens";
  if (r === "content_filter") return "refusal";
  return r == null ? null : "other";
}

/**
 * chat.completions 청크의 usage → 어댑터 계약.
 * 🔴 prompt_tokens = ordinary + cached + cache_write (공식 문서 예제가 셋을 다 뺀다).
 *    둘 다 빼야 ordinary 만 남는다 — cached 만 빼면 캐시쓰기분이 입력 요율(1.0×)로
 *    계상돼 참 비용의 20% 가 조용히 증발한다.
 *    ⚠️ anthropic 은 반대다 — input_tokens 가 이미 캐시 제외 잔여라 빼면 안 된다.
 *       프로바이더마다 회계가 달라 복사하면 틀린다.
 */
export function mapOpenAIUsage(u: {
  prompt_tokens?: number | null;
  completion_tokens?: number | null;
  prompt_tokens_details?: { cached_tokens?: number | null; cache_write_tokens?: number | null } | null;
}): Usage {
  const d = u.prompt_tokens_details;
  const cached = d?.cached_tokens ?? 0;
  // gpt-5.6 계열은 캐시 **쓰기**도 청구한다(1.25×). nano 는 청구가 없어 필드가 비고 → 0.
  const written = d?.cache_write_tokens ?? 0;
  return {
    inputTokens: Math.max(0, (u.prompt_tokens ?? 0) - cached - written),
    outputTokens: u.completion_tokens ?? 0,
    cacheReadTokens: cached,
    cacheWriteTokens: written,
  };
}

/**
 * responseFormat → OpenAI create 파라미터 조각. 없으면 {} (response_format 미주입 = 기존 동작).
 * ⚠️ schema 는 openai SDK 의 ResponseFormatJSONSchema.json_schema.schema 가
 * `{ [key: string]: unknown }`(인덱스 시그니처)로 선언돼 있어, 파라미터의 `object` 타입을
 * (프레시 리터럴이 아닌 참조로) 그대로 흘리면 create() 스프레드 지점에서 할당 불가 에러가 난다.
 * 리턴 타입만 Record<string, unknown> 으로 맞추고 여기서 한 번만 캐스팅.
 */
export function openaiResponseFormat(
  rf: { name: string; schema: object } | undefined
): {
  response_format?: {
    type: "json_schema";
    json_schema: { name: string; strict: true; schema: Record<string, unknown> };
  };
} {
  if (!rf) return {};
  return {
    response_format: {
      type: "json_schema",
      json_schema: { name: rf.name, strict: true, schema: rf.schema as Record<string, unknown> },
    },
  };
}

/**
 * 시스템 메시지 → 내용 블록 둘: [정적 + 캐시 지점] [구분선 + 동적].
 *
 * 🔴 왜 블록을 나누나 — GPT-5.6 이후 OpenAI 캐시는 "앞부분이 같으면 적중"이 아니라 정해진 지점
 *    (마지막 손님 말 끝 · 맨 앞 시스템 메시지 묶음 끝 · 명시 지점)까지 통째로 같아야 맞는다.
 *    정적+동적을 문자열 하나로 합치면 동적이 턴마다 바뀌어 어느 지점도 같지 않다 → 운영 타로톡은
 *    기록 시작(2026-09-28 주)부터 캐시 읽기 0, 입력 전부가 캐시 쓰기(1.25배)로 청구됐다.
 *    정적 블록 끝에 명시 지점을 달면 동적이 달라도 정적 부분은 캐시 읽기(0.1배)가 된다
 *    (2026-12-13 실호출: 동적만 다른 두 요청에서 읽기 6,244).
 * 🔴 모델이 보는 글은 예전과 같다 — 구분선을 둘째 블록 앞에 둬서 이어 붙이면 예전 문자열 그대로다.
 *    동적 블록을 손님 말 뒤로 옮기면 대화 기록까지 캐시되지만, 턴 지시 위치가 바뀌어 화법이 달라질 수
 *    있어 운영자가 고르지 않았다(같은 날) — 순서를 바꾸지 말 것.
 * ⚠️ `prompt_cache_breakpoint` 는 openai SDK 타입에 아직 없다 — 그래서 호출부에서 캐스팅한다.
 */
export function openaiSystemContent(systemStatic: string, systemDynamic: string) {
  const blocks: { type: "text"; text: string; prompt_cache_breakpoint?: { mode: "explicit" } }[] = [
    { type: "text", text: systemStatic, prompt_cache_breakpoint: { mode: "explicit" } },
  ];
  if (systemDynamic) blocks.push({ type: "text", text: `\n\n---\n\n${systemDynamic}` });
  return blocks;
}

export const openaiAdapter: ProviderAdapter = {
  async *stream({
    systemStatic,
    systemDynamic,
    messages,
    maxTokens,
    model,
    responseFormat,
  }: AdapterStreamArgs) {
    // 정적·동적을 한 system 메시지의 내용 블록 둘로 — 정적 끝에 캐시 지점(openaiSystemContent 주석).
    const system = openaiSystemContent(systemStatic, systemDynamic) as OpenAI.Chat.ChatCompletionContentPartText[];
    const stream = await client().chat.completions.create({
      model,
      // ⚠️ GPT-5(o-series 계열)는 max_tokens(deprecated)를 미지원 → max_completion_tokens 사용.
      // openai@7.4 타입 확인: max_tokens 는 "not compatible with o-series models" 로 명시됨.
      max_completion_tokens: maxTokens,
      // 별콩이는 thinking OFF 상당 → reasoning 최소화(anthropic 어댑터의 thinking:disabled 와 대응).
      // ⚠️ 값은 모델별로 다르다(계정 실호출 확인): gpt-5-mini/nano 는 "minimal"·"low" 만, gpt-5.6-luna
      //   는 "none"·"low" 만 지원("minimal"→400). 셋 다 되는 유일한 값이 "low" 라 이걸 쓴다.
      //   gpt-6-luna(2026-12-13 nano 대체)도 "low" 를 받는다 — 실호출 확인.
      reasoning_effort: "low",
      stream: true,
      // usage 는 이 옵션을 켜야 **마지막 청크**에 실려 온다(기본은 안 준다).
      stream_options: { include_usage: true },
      messages: [{ role: "system", content: system }, ...messages],
      ...openaiResponseFormat(responseFormat),
    });
    let stop: StopReason = null;
    let usage: Usage | null = null;
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) yield delta;
      const fr = chunk.choices[0]?.finish_reason;
      if (fr) stop = mapOpenAIFinish(fr);
      // usage 청크는 choices 가 빈 배열이다 — 위 옵셔널 체이닝이 이미 안전하게 넘긴다.
      if (chunk.usage) {
        usage = mapOpenAIUsage(chunk.usage);
      }
    }
    return { stop, usage };
  },
  isRetryableError(err: unknown) {
    const status = (err as { status?: number })?.status;
    if (status === 429 || status === 500 || status === 503 || status === 529) return true;
    // 연결 단절은 status 가 없다. OpenAI SDK 의 Stream 은 anthropic 과 달리 body 스트림 에러를
    // 감싸지 않고 그대로 던져서 undici 의 `TypeError: terminated` 가 올라온다
    // (2026-09-28 prod /api/relationship/chat). 첫 조각 방출 전이면 streamChat 이 재호출한다.
    return isTransientConnectionError(err);
  },
};
