import { test } from "node:test";
import assert from "node:assert/strict";
import { buildQuestionJsonLd, questionSitemapEntries, QUESTIONS, type QuestionEntry } from "./questions.ts";

const e: QuestionEntry = {
  title: "t", description: "d", tag: "reunion", opener: "o", answer: "a",
  sections: [{ h: "h", body: "b" }],
  faq: [{ q: "a</script><b>", a: "x" }, { q: "q2", a: "a2" }],
  asks: ["x", "y"], publishedAt: "2026-12-01",
};

test("JSON-LD — 본문의 </script> 가 블록을 끝내지 못한다", () => {
  const s = buildQuestionJsonLd(e);
  assert.equal(s.includes("</script>"), false);
  const j = JSON.parse(s);
  assert.equal(j["@type"], "FAQPage");
  assert.equal(j.mainEntity[0].name, "a</script><b>");
});

test("sitemap 항목 — 글마다 URL 하나", () => {
  assert.deepEqual(questionSitemapEntries("https://x", { a: e, b: e }).map((x) => x.url), ["https://x/guide/q/a", "https://x/guide/q/b"]);
  assert.deepEqual(questionSitemapEntries("https://x", {}), []);
});

test("계약: sitemap() 에 공개된 고민 글이 정확히 한 번씩", async () => {
  const { default: sitemap } = await import("../../app/sitemap.ts");
  const urls = sitemap().map((x) => x.url);
  for (const slug of Object.keys(QUESTIONS)) assert.equal(urls.filter((u) => u.endsWith(`/guide/q/${slug}`)).length, 1, slug);
});
