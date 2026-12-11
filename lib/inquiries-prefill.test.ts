import test from "node:test";
import assert from "node:assert/strict";
import { parseSupportPrefill } from "./inquiries-prefill.ts";
import { INQUIRY_TITLE_MAX } from "./inquiries.ts";

const p = (s: string) => new URLSearchParams(s);

test("분류·제목·본문을 그대로 읽는다", () => {
  assert.deepEqual(
    parseSupportPrefill(p(`category=refund&title=${encodeURIComponent("환불 요청")}&body=${encodeURIComponent("본문 내용")}`)),
    { category: "refund", title: "환불 요청", body: "본문 내용" },
  );
});

test("없거나 잘못된 분류는 usage, 제목·본문은 빈 문자열", () => {
  assert.deepEqual(parseSupportPrefill(p("")), { category: "usage", title: "", body: "" });
  assert.equal(parseSupportPrefill(p("category=hack")).category, "usage");
});

test("긴 제목은 INQUIRY_TITLE_MAX, 긴 본문은 1000자로 자른다", () => {
  const r = parseSupportPrefill(p(`title=${"가".repeat(200)}&body=${"나".repeat(1500)}`));
  assert.equal(r.title.length, INQUIRY_TITLE_MAX);
  assert.equal(r.body.length, 1000);
});
