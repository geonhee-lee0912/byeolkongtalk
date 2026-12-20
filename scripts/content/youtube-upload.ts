// 유튜브 쇼츠 올리기 — 업로드.md 의 한 칸(제목·설명)을 그대로 넣어 '비공개 + 예약 공개'로 올린다.
// 실행(본 폴더에서): node --env-file=.env.local --import tsx <이 파일> <업로드.md> <칸 ID> --at "2026-12-18 20:00" [--go]
//   --go 가 없으면 아무것도 안 올리고 무엇을 보낼지만 찍는다. --at 이 없으면 비공개로만 올린다(공개는 스튜디오에서 손으로).
// 권한: youtube-login.ts 로 받은 토큰에 youtube.upload 가 있어야 한다. 토큰 값은 출력하지 않는다.
import { readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { exchangeRefreshToken } from "./sources/youtube.ts";
import { httpFail } from "./creds.ts";

export type UploadItem = { id: string; video: string; title: string; description: string; tags: string[] };

/** 업로드.md 에서 `## <ID> · …` 칸 하나를 읽는다. 영상 파일은 제목 줄의 `…mp4`, 설명은 "설명:" 아래 코드 블록 */
export function parseUploadSection(md: string, id: string): UploadItem {
  const sections = md.split(/^(?=## )/m);
  const sec = sections.find((s) => new RegExp(`^## ${id} ·`).test(s));
  if (!sec) throw new Error(`업로드.md 에 '## ${id} ·' 칸이 없어`);
  const yt = sec.split(/^### 유튜브 쇼츠\s*$/m)[1]?.split(/^### /m)[0];
  if (!yt) throw new Error(`${id}: '### 유튜브 쇼츠' 칸이 없어`);
  const video = sec.match(/^## .*`([^`]+\.mp4)`/m)?.[1];
  const title = yt.match(/^- \*\*제목:\*\*\s*(.+)$/m)?.[1]?.trim();
  const description = yt.match(/\*\*설명:\*\*\s*\n```\n([\s\S]*?)\n```/)?.[1];
  if (!video || !title || description === undefined) throw new Error(`${id}: 영상 파일·제목·설명 중 하나를 못 찾았어`);
  const tags = [...new Set([...`${title}\n${description}`.matchAll(/#([^\s#]+)/g)].map((m) => m[1]))];
  return { id, video, title, description, tags };
}

/** "2026-12-18 20:00"(한국 시각) → ISO. 형식이 틀리면 에러 */
export function kstToIso(s: string): string {
  const m = s.trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})$/);
  if (!m) throw new Error(`--at 은 "YYYY-MM-DD HH:MM"(한국 시각): ${s}`);
  // 없는 날짜(2027-02-29)는 Date 가 다음 날로 넘겨 버려 미리보기와 실제 예약이 달라진다 — 한국 시각으로 되돌려 입력과 같을 때만 받는다
  const t = new Date(`${m[1]}T${m[2]}:00+09:00`).getTime();
  const back = Number.isNaN(t) ? "" : new Date(t + 9 * 3_600_000).toISOString().slice(0, 16);
  if (back !== `${m[1]}T${m[2]}`) throw new Error(`--at 이 달력에 없는 날짜·시각이야: ${s}`);
  return new Date(t).toISOString();
}

/** 유튜브가 거절하는 값을 올리기 전에 잡는다(제목 100자·설명 5000자·꺾쇠 금지·예약은 미래) */
export function checkItem(item: UploadItem, publishAt: string | undefined, now = Date.now()): string[] {
  const p: string[] = [];
  if ([...item.title].length > 100) p.push(`제목이 100자를 넘어(${[...item.title].length}자)`);
  if ([...item.description].length > 5000) p.push("설명이 5000자를 넘어");
  if (/[<>]/.test(item.title + item.description)) p.push("제목·설명에 < > 가 있어(유튜브가 거절)");
  if (publishAt && Date.parse(publishAt) < now + 10 * 60_000) p.push("예약 시각은 지금부터 10분 뒤 이후여야 해");
  return p;
}

export function buildMetadata(item: UploadItem, publishAt: string | undefined) {
  return {
    snippet: { title: item.title, description: item.description, tags: item.tags, categoryId: "22", defaultLanguage: "ko", defaultAudioLanguage: "ko" },
    // 예약 공개는 private + publishAt 일 때만 된다. --at 이 없으면 비공개로 남는다(절대 바로 공개하지 않음)
    status: { privacyStatus: "private", ...(publishAt ? { publishAt } : {}), selfDeclaredMadeForKids: false },
  };
}

async function upload(path: string, meta: ReturnType<typeof buildMetadata>): Promise<string> {
  const token = await exchangeRefreshToken();
  const bytes = readFileSync(path);
  const init = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json; charset=UTF-8",
      "x-upload-content-length": String(bytes.length),
      "x-upload-content-type": "video/mp4",
    },
    body: JSON.stringify(meta),
  });
  if (!init.ok) {
    const why = await httpFail(init);
    throw new Error(why.includes("insufficient") || why.includes("PERMISSION") ? `업로드 권한이 없어 — youtube-login 으로 다시 로그인(${why})` : `시작 실패: ${why}`);
  }
  const loc = init.headers.get("location");
  if (!loc) throw new Error("시작 응답에 업로드 주소가 없어");
  const put = await fetch(loc, { method: "PUT", headers: { "content-type": "video/mp4" }, body: bytes });
  if (!put.ok) throw new Error(`파일 전송 실패: ${await httpFail(put)}`);
  return ((await put.json()) as { id: string }).id;
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  const [mdPath, id] = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--at");
  if (!mdPath || !id) throw new Error('사용법: youtube-upload.ts <업로드.md> <칸 ID> [--at "YYYY-MM-DD HH:MM"] [--go]');
  const item = parseUploadSection(readFileSync(mdPath, "utf8"), id);
  const at = flag("--at");
  const publishAt = at ? kstToIso(at) : undefined;
  const videoPath = join(dirname(mdPath), item.video);
  const mb = (statSync(videoPath).size / 1048576).toFixed(1);
  console.log(`[${id}] ${item.video} (${mb}MB)\n제목: ${item.title}\n태그: ${item.tags.join(", ")}\n공개: ${at ? `비공개 → ${at} (한국 시각) 자동 공개` : "비공개로만(공개는 스튜디오에서)"}\n--- 설명 ---\n${item.description}\n------------`);
  const problems = checkItem(item, publishAt);
  if (problems.length) throw new Error(problems.join(" / "));
  if (!args.includes("--go")) return console.log("미리 보기만 했어. 올리려면 --go 를 붙여.");
  const videoId = await upload(videoPath, buildMetadata(item, publishAt));
  console.log(`올렸어: https://youtu.be/${videoId}  (스튜디오: https://studio.youtube.com/video/${videoId}/edit)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((e) => { console.error(`실패: ${(e as Error).message}`); process.exit(1); });
}
