import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isUiEvent } from "./ui-events";

// 계약: 하단 탭 클릭을 남긴다 — 탭으로 갔는지 화면 안 링크로 갔는지 가르려고(스펙 2026-12-06-홈-1단계-2027년-고민 §6).
test("하단 탭 클릭은 tab_clicked {tab, from_path} 로 남고, 서버 허용 목록에 있다", () => {
  assert.ok(isUiEvent("tab_clicked"), "허용 목록에 없으면 /api/event 가 버린다");
  const s = readFileSync("components/layout/BottomTab.tsx", "utf8");
  assert.match(s, /trackUiEvent\("tab_clicked", \{ meta: \{ tab: tab\.key, from_path: pathname \} \}\)/);
});
