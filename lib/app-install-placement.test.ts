// 소스 계약 — 웹 '앱 받기' 띠·카드의 자리와 가드(설계 docs/superpowers/specs/2026-12-14-웹-앱받기-배너-design.md 4-2·4-3).
// 자리가 밀리거나 공유 화면 가드가 빠져도 타입·빌드는 통과하므로 글자로 잠근다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const read = (p: string) => stripComments(readFileSync(new URL(`../${p}`, import.meta.url), "utf8")).replace(/\r\n/g, "\n");

test("홈 — 띠가 큰 배너(캐러셀)보다 먼저", () => {
  const home = read("app/page.tsx");
  const strip = home.indexOf("<AppInstallStrip");
  assert.ok(strip > 0, "홈에 <AppInstallStrip 이 없다");
  assert.ok(strip < home.indexOf("<HeroCarousel"), "띠는 캐러셀 위");
});

test("타로 결과 — '대화 전체 다시보기' 아래, '다음엔 뭐 볼래?'(추천 묶음) 위", () => {
  const tarot = read("app/tarot/result/page.tsx");
  const t = tarot.indexOf('<AppInstallCard slot="web_tarot_result"');
  assert.ok(t > 0, "타로 결과에 카드가 없다");
  assert.ok(t > tarot.indexOf("대화 전체 다시보기"));
  assert.ok(t < tarot.indexOf("<ResultUpsell"));
});

test("운세 리포트 결과 — '공유하기' 아래, 앱 알림 묻기 위, 공유로 남이 연 화면엔 없음", () => {
  const fortune = read("app/fortune/result/page.tsx");
  const f = fortune.indexOf('<AppInstallCard slot="web_fortune_result"');
  assert.ok(f > 0, "운세 리포트 결과에 카드가 없다");
  assert.ok(f > fortune.lastIndexOf("공유하기", f));
  assert.ok(f < fortune.indexOf("<PushMomentAsk"));
  assert.match(fortune.slice(f - 40, f), /!isPublic &&\s*$/);
});

test("띠·카드 둘 다 web-only 로 감싼다(앱 웹뷰에선 숨김)", () => {
  const comp = read("components/common/AppInstall.tsx");
  assert.ok((comp.match(/web-only/g) ?? []).length >= 2);
});

test("띠 '앱 받기' — 누르는 중에 링크를 지우지 않는다(숨김 기록은 바로, 치우기는 다음 차례)", () => {
  // 클릭 처리 중 <a> 가 DOM 에서 빠지면 사파리·앱 안 브라우저가 이동을 안 할 수 있다(최종 리뷰 지적)
  const comp = read("components/common/AppInstall.tsx");
  const i = comp.indexOf('href={storeUrl(os, "web_home")}');
  assert.ok(i > 0);
  const handler = comp.slice(i, comp.indexOf("</a>", i));
  assert.match(handler, /hideStrip\(/);
  assert.match(handler, /setTimeout\(/);
  assert.doesNotMatch(handler, /\bclose\(\)/);
});

test("띠 펼침 애니메이션은 끝난 뒤 높이 상한을 남기지 않는다(큰 글자 폰에서 잘림 방지)", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const rule = css.slice(css.indexOf(".animate-strip-open"), css.indexOf("}", css.indexOf(".animate-strip-open")));
  assert.match(rule, /strip-open [\d.]+s ease-out backwards/);
});

test("초대 표시가 있으면 띠·카드 둘 다 그리지 않는다", () => {
  // 초대받아 온 사람은 웹에서 가입을 먼저 마친다 — 띠(마운트 effect)와 카드 둘 다 같은 가드를 쓴다
  const comp = read("components/common/AppInstall.tsx");
  const guards = comp.match(/hasReferralMarker\(document\.cookie\)/g) ?? [];
  assert.ok(guards.length >= 2, `초대 가드가 ${guards.length}곳뿐이다(띠·카드 2곳 필요)`);
});
