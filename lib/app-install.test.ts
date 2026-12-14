import { test } from "node:test";
import assert from "node:assert/strict";
import {
  APP_INSTALL_COPY, STRIP_HIDE_KEY, STRIP_HIDE_MS,
  hideStrip, isStripHidden, storeTarget, storeUrl,
} from "./app-install.ts";

const IOS_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const IOS_INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22F76 Instagram 380.0.0.0 (iPhone15,2; iOS 18_5; ko_KR; ko; scale=3.00; 1179x2556)";
const OLD_IPAD = "Mozilla/5.0 (iPad; CPU OS 12_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const ANDROID_CHROME = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const ANDROID_KAKAO = "Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 KAKAOTALK 10.9.0";
const IPADOS_DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const OUR_APP = `${IOS_SAFARI} ByeolkongApp/1.2.0 (ios)`;

test("storeTarget — 폰 웹·앱 안 브라우저는 ios/android, 나머지는 null", () => {
  assert.equal(storeTarget(IOS_SAFARI), "ios");
  assert.equal(storeTarget(IOS_INSTAGRAM), "ios");
  assert.equal(storeTarget(OLD_IPAD), "ios");
  assert.equal(storeTarget(ANDROID_CHROME), "android");
  assert.equal(storeTarget(ANDROID_KAKAO), "android");
  assert.equal(storeTarget(IPADOS_DESKTOP), null);
  assert.equal(storeTarget(WINDOWS), null);
  assert.equal(storeTarget(OUR_APP), null);
  assert.equal(storeTarget(""), null);
});

test("storeUrl — pt 있으면 캠페인 링크, 없으면 앱 링크만", () => {
  assert.equal(storeUrl("ios", "web_home", ""), "https://apps.apple.com/app/id6838188783");
  assert.equal(storeUrl("ios", "web_home", "123456"), "https://apps.apple.com/app/apple-store/id6838188783?pt=123456&ct=web_home&mt=8");
  assert.equal(
    storeUrl("android", "web_tarot_result", ""),
    "https://play.google.com/store/apps/details?id=com.byeolkongtalk.app&referrer=utm_source%3Dweb%26utm_medium%3Dbanner%26utm_campaign%3Dweb_tarot_result",
  );
  assert.doesNotMatch(storeUrl("android", "web_home", "x"), /\.dev/);
});

test("7일 숨김 — 경계·막힌 저장소·깨진 값", () => {
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  const now = Date.UTC(2026, 11, 14);
  assert.equal(isStripHidden(() => store, now), false);
  hideStrip(() => store, now);
  assert.equal(isStripHidden(() => store, now + STRIP_HIDE_MS - 1), true);
  assert.equal(isStripHidden(() => store, now + STRIP_HIDE_MS), false);
  mem.set(STRIP_HIDE_KEY, "abc");
  assert.equal(isStripHidden(() => store, now), false);
  const blocked = () => { throw new Error("SecurityError"); };
  assert.equal(isStripHidden(blocked, now), false);
  assert.doesNotThrow(() => hideStrip(blocked, now));
});

test("문구 — 세 자리 같은 글", () => {
  assert.deepEqual(APP_INSTALL_COPY, { title: "별콩톡 앱이 나왔어", sub: "매일 아침 별 흐름, 앱으로 받아봐", cta: "앱 받기" });
});
