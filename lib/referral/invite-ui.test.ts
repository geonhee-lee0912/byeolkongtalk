// 친구 초대 화면 다듬기(운영자 12-19 시안) — 자리·문구가 밀려도 타입·빌드는 통과하므로 소스 글자로 잠근다.
// 설계 docs/superpowers/specs/2026-12-19-친구-초대-화면-다듬기-design.md
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const read = (rel: string) =>
  stripComments(readFileSync(new URL(rel, import.meta.url), "utf8")).replace(/\r\n/g, "\n");

test("마이 탭 — 친구 초대 칸은 내 사주(지인 사주 포함) 아래, 계정 위", () => {
  const mypage = read("../../app/mypage/page.tsx");
  const invite = mypage.indexOf("<InviteFriends");
  assert.ok(invite > 0, "마이 탭에 <InviteFriends 가 없다");
  assert.equal(mypage.indexOf("<InviteFriends", invite + 1), -1, "초대 칸은 한 곳");
  assert.ok(invite > mypage.indexOf("지인 사주"), "지인 사주 아래");
  assert.ok(invite > mypage.indexOf("<StorageSummary"), "보관함 아래");
  const account = mypage.indexOf(">\n          계정\n");
  assert.ok(account > 0, "계정 제목을 찾지 못했다");
  assert.ok(invite < account, "계정 위");
});

test("공유 버튼 — '링크 복사' 버튼, 주소 줄은 없다", () => {
  const buttons = read("../../components/referral/InviteShareButtons.tsx");
  assert.match(buttons, />\s*링크 복사\s*</);
  assert.doesNotMatch(buttons, /링크 보내기/);
  assert.doesNotMatch(buttons, /\{link\}/, "주소를 글자로 그리지 않는다");
});

test("카톡 보내기 카드는 초대 전용 그림을 쓴다", () => {
  const buttons = read("../../components/referral/InviteShareButtons.tsx");
  assert.match(buttons, /imageUrl:\s*`\$\{location\.origin\}\$\{INVITE_OG_PATH\}`/);
});

test("초대 링크 미리보기(og·twitter)도 초대 전용 그림, 설명엔 별 개수", () => {
  const layout = read("../../app/invite/[code]/layout.tsx");
  assert.match(layout, /url:\s*INVITE_OG_PATH/);
  assert.equal(layout.match(/images:\s*\[OG_IMAGE\]/g)?.length, 2, "og·twitter 둘 다");
  assert.match(layout, /DESC = `지금 가입하면 별 \$\{INVITE_TOTAL_STARS\}개를 받아요`/);
  assert.doesNotMatch(layout, /@\/lib\/seo\/metadata/, "공용 그림을 쓰지 않는다");
});

test("가입 끝 화면 — 앱 받기·웹에서 계속하기가 맨 아래 한 묶음, 앱 받기를 못 그리면 웹 버튼이 주 버튼", () => {
  const page = read("../../app/invite/[code]/page.tsx");
  const group = page.indexOf('<AppInstallButton slot="web_invite_done"');
  assert.ok(group > 0);
  const web = page.indexOf("웹에서 계속하기", group);
  assert.ok(web > group, "웹 버튼이 앱 받기 바로 아래");
  assert.match(page.slice(group, web), /storeOs \? "btn-secondary" : "btn-primary"/);
  assert.doesNotMatch(page, /AppInstallCard/, "가운데 카드는 없앴다");
});
