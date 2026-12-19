// 친구 초대 공유 버튼 누름 기록 — 클라이언트 컴포넌트라 유닛으로 못 돌려 소스 계약으로 잠근다.
// 누름은 버튼 onClick 에서 한 번만 센다(카카오 실패 → 링크 보내기 → 복사로 넘어가도 두 번 세지 않게).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const buttons = read("../../components/referral/InviteShareButtons.tsx");
const mypage = read("../../components/mypage/InviteFriends.tsx");
const invitePage = read("../../app/invite/[code]/page.tsx");

test("공유 버튼 2개(카카오톡·링크 복사)가 각각 invite_share_clicked 를 method 와 함께 보낸다", () => {
  assert.equal(buttons.match(/trackUiEvent\("invite_share_clicked"/g)?.length, 2);
  for (const m of ["copy", "kakao"]) {
    assert.match(buttons, new RegExp(`method:\\s*"${m}"`));
  }
  // 폰 공유창 버튼('링크 보내기')은 '링크 복사'로 바뀌었다(운영자 12-19)
  assert.doesNotMatch(buttons, /method:\s*"device"/);
  // 두 호출 모두 meta 안에 surface 를 넘긴다(prop 선언만으로 통과하지 않게)
  assert.equal(
    buttons.match(/trackUiEvent\("invite_share_clicked",\s*\{\s*meta:\s*\{[^}]*surface/g)?.length,
    2,
  );
});

test("copyLink·shareLink·shareKakao 본문 안에서는 기록하지 않는다 — 폴백 연쇄가 두 번 세지 않게", () => {
  for (const name of ["copyLink", "shareLink", "shareKakao"]) {
    const start = buttons.indexOf(`const ${name} =`);
    assert.ok(start >= 0, `${name} 가 있어야 한다`);
    const end = buttons.indexOf("\n  };\n", start);
    assert.ok(end > start, `${name} 끝을 찾아야 한다`);
    assert.doesNotMatch(buttons.slice(start, end), /trackUiEvent/, `${name} 안에 trackUiEvent 금지`);
  }
});

test("호출처가 surface 를 넘긴다", () => {
  assert.match(mypage, /<InviteShareButtons[^>]*surface="mypage"/);
  assert.match(invitePage, /<InviteShareButtons[^>]*surface="invite_self"/);
});
