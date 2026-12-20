import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMetadata, checkItem, kstToIso, parseUploadSection } from "./youtube-upload.ts";

const MD = [
  "# 3주차 업로드",
  "## A1 · 12-14 · 첫 칸 — `A1-첫칸.mp4` (19.8초)",
  "### 유튜브 쇼츠",
  "- **제목:** 첫 칸 제목 #타로 #shorts",
  "- **설명:**",
  "```",
  "첫 칸 설명",
  "```",
  "## A3 · 12-16 · 셋째 칸 — `A3-솔로.mp4` (25.7초)",
  "### 인스타 릴스 캡션",
  "```",
  "인스타 글 #인스타만",
  "```",
  "### 유튜브 쇼츠",
  "- **제목:** 솔로 탈출 할 수 있을까? #타로 #shorts",
  "- **설명:**",
  "```",
  "마음 가는 카드 하나 골라 봐 🎄",
  "",
  "#솔로탈출 #연애운 #타로",
  "```",
  "",
  "### 유튜브 고정 댓글",
  "```",
  "댓글 #댓글만",
  "```",
].join("\n");

test("업로드.md 에서 고른 칸의 유튜브 제목·설명·영상 파일만 읽는다", () => {
  const it = parseUploadSection(MD, "A3");
  assert.equal(it.video, "A3-솔로.mp4");
  assert.equal(it.title, "솔로 탈출 할 수 있을까? #타로 #shorts");
  assert.equal(it.description, "마음 가는 카드 하나 골라 봐 🎄\n\n#솔로탈출 #연애운 #타로");
  // 태그는 제목·설명의 해시태그만, 중복 없이 — 인스타 글·댓글 것은 섞이지 않는다
  assert.deepEqual(it.tags, ["타로", "shorts", "솔로탈출", "연애운"]);
});

test("없는 칸이면 에러", () => {
  assert.throws(() => parseUploadSection(MD, "B9"), /B9/);
  // A1 이 A10 같은 칸에 잘못 걸리지 않게 ID 뒤 ' ·' 까지 맞춘다
  assert.throws(() => parseUploadSection(MD, "A"), /'## A ·'/);
});

test("한국 시각을 ISO 로, 틀린 형식은 거절", () => {
  assert.equal(kstToIso("2026-12-18 20:00"), "2026-12-18T11:00:00.000Z");
  assert.throws(() => kstToIso("12-18 20:00"));
});

test("달력에 없는 날짜·시각은 다음 날로 넘기지 말고 거절", () => {
  // Date 는 2027-02-29 를 3월 1일로 바꿔 버린다 — 미리보기와 실제 예약이 달라진다(PR #199 Codex 지적)
  for (const s of ["2027-02-29 20:00", "2026-04-31 20:00", "2026-13-01 20:00", "2026-12-18 25:00", "2026-12-18 24:00", "2026-12-18 20:60"]) {
    assert.throws(() => kstToIso(s), /달력에 없는/, s);
  }
  assert.equal(kstToIso("2028-02-29 20:00"), "2028-02-29T11:00:00.000Z"); // 윤년은 그대로
  assert.equal(kstToIso("2026-12-31 23:59"), "2026-12-31T14:59:00.000Z");
});

test("예약은 늘 비공개 + publishAt, 예약이 없어도 바로 공개하지 않는다", () => {
  const it = parseUploadSection(MD, "A3");
  assert.deepEqual(buildMetadata(it, "2026-12-18T11:00:00.000Z").status, { privacyStatus: "private", publishAt: "2026-12-18T11:00:00.000Z", selfDeclaredMadeForKids: false });
  assert.equal(buildMetadata(it, undefined).status.privacyStatus, "private");
  assert.equal("publishAt" in buildMetadata(it, undefined).status, false);
});

test("유튜브가 거절할 값을 미리 잡는다", () => {
  const it = parseUploadSection(MD, "A3");
  const now = Date.parse("2026-12-18T10:00:00Z");
  assert.deepEqual(checkItem(it, "2026-12-18T11:00:00.000Z", now), []);
  assert.match(checkItem(it, "2026-12-18T10:05:00.000Z", now).join(), /10분/);
  assert.match(checkItem({ ...it, title: "가".repeat(101) }, undefined, now).join(), /100자/);
  assert.match(checkItem({ ...it, description: "a<b" }, undefined, now).join(), /< >/);
});
