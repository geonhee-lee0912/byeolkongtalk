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
