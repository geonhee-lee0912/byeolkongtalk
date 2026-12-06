import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// 글 데이터만 담은 PR 은 묻지 않고 매주 올라간다(docs/agent/deploy.md). 그 json 을 지키는 계약 테스트
// (금지 표현·없는 태그·없는 카드·날짜)가 CI 에서 돌려면 test.yml 의 paths 에 data 가 있어야 한다.
test("CI 는 data/**.json 만 바뀐 push 에서도 돈다", () => {
  const yml = readFileSync(new URL("../../.github/workflows/test.yml", import.meta.url), "utf8");
  assert.match(yml, /-\s*"data\/\*\*\.json"/);
});
