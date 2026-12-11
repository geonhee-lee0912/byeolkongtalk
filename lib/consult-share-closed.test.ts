// 계약: 상담 결과(타로·사주 상담) 공유를 닫았다(운영자 12-11) — 공유 문구·공개 화면에 손님 고민과 대화 전체가 실렸다.
// 운세·별마루·사주 MBTI·별자리 공유는 그대로다. 공개 조회·미리보기 그림은 public-reading·og/consult-og-closed 테스트가 잠근다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { closedResultView } from "./consult-share-closed.ts";

const src = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const TAROT = "app/tarot/result/page.tsx";
const SAJU = "app/(consultations)/saju/result/page.tsx";

test("타로·사주 상담 결과 화면에 공유 버튼이 없다", () => {
  assert.ok(!existsSync("components/saju/ShareButtons.tsx"));
  assert.doesNotMatch(src("components/tarot/TarotShareButtons.tsx"), /export default/);
  for (const f of [TAROT, SAJU]) assert.doesNotMatch(src(f), /ShareButtons/, f);
});

test("닫힘 화면: 비로그인(401)은 로그인하고 이 결과로 돌아오는 길, 남(403)은 길 없음, 그 밖은 닫힘 아님", () => {
  assert.deepEqual(closedResultView(401, "/tarot/result?id=r1"), {
    loginHref: "/login?next=%2Ftarot%2Fresult%3Fid%3Dr1",
  });
  assert.deepEqual(closedResultView(401, "/saju/result?id=r1"), {
    loginHref: "/login?next=%2Fsaju%2Fresult%3Fid%3Dr1",
  });
  assert.deepEqual(closedResultView(403, "/tarot/result?id=r1"), { loginHref: null });
  for (const status of [200, 404, 500]) assert.equal(closedResultView(status, "/tarot/result?id=r1"), null, String(status));
});

test("남이 연 타로·사주 결과는 공개 조회 없이 같은 닫힘 화면(안내·별콩톡 시작·로그인 길)", () => {
  const screen = src("components/common/ShareClosedScreen.tsx");
  assert.match(screen, /공유가 끝난 결과야/);
  assert.match(screen, /href="\/"/);
  assert.match(screen, /내 결과라면 로그인해서 볼 수 있어/);
  for (const [f, path] of [[TAROT, "/tarot/result?id="], [SAJU, "/saju/result?id="]] as const) {
    const s = src(f);
    assert.doesNotMatch(s, /\/public`/, f);
    assert.ok(s.includes(`closedResultView(r.status, \`${path}\${id}\`)`), f);
    assert.match(s, /<ShareClosedScreen loginHref=\{closed\.loginHref\} \/>/, f);
  }
});

test("운세 결과 공유 시트가 쓰는 칸·아이콘은 그대로 있다", () => {
  const s = src("components/tarot/TarotShareButtons.tsx");
  for (const name of ["function ShareOption", "const SHARE_ICON", "const KAKAO_ICON", "const LINK_ICON", "const SAVE_ICON"]) {
    assert.match(s, new RegExp(`export ${name}\\b`), name);
  }
});
