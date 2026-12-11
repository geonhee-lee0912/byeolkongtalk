// 계약: 상담 결과(타로·사주 상담) 공유를 닫았다(운영자 12-11) — 공유 문구·공개 화면에 손님 고민과 대화 전체가 실렸다.
// 운세·별마루·사주 MBTI·별자리 공유는 그대로다. 공개 조회·미리보기 그림은 public-reading·og/consult-og-closed 테스트가 잠근다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const src = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const TAROT = "app/tarot/result/page.tsx";
const SAJU = "app/(consultations)/saju/result/page.tsx";

test("타로·사주 상담 결과 화면에 공유 버튼이 없다", () => {
  assert.ok(!existsSync("components/saju/ShareButtons.tsx"));
  assert.doesNotMatch(src("components/tarot/TarotShareButtons.tsx"), /export default/);
  for (const f of [TAROT, SAJU]) assert.doesNotMatch(src(f), /ShareButtons/, f);
});

test("남이 연 타로 결과는 공개 조회 없이 '공유가 끝난 결과' 안내와 별콩톡 시작 버튼만", () => {
  const s = src(TAROT);
  assert.doesNotMatch(s, /\/public`/);
  assert.match(s, /공유가 끝난 결과야/);
  assert.match(s, /href="\/"/);
});

test("운세 결과 공유 시트가 쓰는 칸·아이콘은 그대로 있다", () => {
  const s = src("components/tarot/TarotShareButtons.tsx");
  for (const name of ["function ShareOption", "const SHARE_ICON", "const KAKAO_ICON", "const LINK_ICON", "const SAVE_ICON"]) {
    assert.match(s, new RegExp(`export ${name}\\b`), name);
  }
});
