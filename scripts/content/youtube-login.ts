// 유튜브 애널리틱스 1회 로그인 — refresh token 을 .content-tokens.json 에 저장한다.
// 실행: <env 올린 셸> node --import tsx scripts/content/youtube-login.ts
// 브라우저가 열리면 쇼츠 올리는 채널의 구글 계정으로 허용만 누른다. 토큰 값은 출력하지 않는다.
// --cloud: 클라우드 댓글 작업용 토큰을 따로 받는다(댓글 권한 force-ssl 만, yt_cloud_refresh_token 에 저장 — 로컬 토큰은 그대로).
import { createServer } from "node:http";
import { exec } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readEnv, writeTokensAtomic } from "./creds.ts";

const id = readEnv("YT_OAUTH_CLIENT_ID");
const secret = readEnv("YT_OAUTH_CLIENT_SECRET");
if (!id || !secret) {
  console.error("YT_OAUTH_CLIENT_ID·YT_OAUTH_CLIENT_SECRET 가 .env.local 에 없어");
  process.exit(1);
}
const state = randomBytes(16).toString("hex");
const cloud = process.argv.includes("--cloud");

const server = createServer(async (req, res) => {
  const u = new URL(req.url ?? "/", "http://127.0.0.1");
  if (u.pathname !== "/cb") return void res.writeHead(404).end();
  const code = u.searchParams.get("code");
  if (u.searchParams.get("state") !== state || !code) {
    res.writeHead(400).end("state 불일치 또는 code 없음");
    return;
  }
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: id, client_secret: secret, redirect_uri: redirect }),
  });
  const j = (await r.json()) as { refresh_token?: string; error?: string };
  if (!r.ok || !j.refresh_token) {
    res.writeHead(500, { "content-type": "text/plain; charset=utf-8" }).end("실패 — 터미널을 봐");
    console.error(`실패: ${j.error ?? r.status} (refresh token 이 안 왔으면 계정 권한에서 앱을 지우고 다시)`);
  } else {
    writeTokensAtomic(cloud ? { yt_cloud_refresh_token: j.refresh_token } : { yt_refresh_token: j.refresh_token });
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" }).end("저장됨 — 이 창은 닫아도 돼");
    console.log("저장됨");
  }
  server.close();
});

let redirect = "";
server.listen(0, "127.0.0.1", () => {
  const port = (server.address() as { port: number }).port;
  redirect = `http://127.0.0.1:${port}/cb`;
  const q = new URLSearchParams({
    client_id: id,
    redirect_uri: redirect,
    response_type: "code",
    // 분석(읽기) + 쇼츠 올리기 + 공개 영상 정보 읽기(조회수·검색 — 잘 되는 쇼츠 조사용) + 우리 영상에 댓글 달기(force-ssl).
    // 다시 로그인하면 이 넷이 든 토큰으로 바뀐다
    scope: (cloud ? ["https://www.googleapis.com/auth/youtube.force-ssl"] : [
      "https://www.googleapis.com/auth/yt-analytics.readonly",
      "https://www.googleapis.com/auth/youtube.upload",
      "https://www.googleapis.com/auth/youtube.readonly",
      "https://www.googleapis.com/auth/youtube.force-ssl",
    ]).join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
  });
  const url = `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
  console.log("브라우저에서 이 주소를 열어 허용을 눌러:\n" + url);
  exec(process.platform === "win32" ? `start "" "${url}"` : `open "${url}"`);
});
