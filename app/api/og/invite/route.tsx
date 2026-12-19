// 친구 초대 공유 그림(1200×630) — 카톡 보내기 카드와 초대 링크 미리보기(og·twitter)가 쓴다(lib/referral/invite-og.ts).
// 운영자 12-19 시안 A: 밝은 크림 바탕 + 웃는 별콩이 + "친구가 보낸 별 N개 선물"
// (docs/superpowers/specs/assets/2026-12-19-친구-초대-화면-다듬기/정답-2카톡그림A.png).
// 누구에게나 같은 그림이라 빌드 때 한 번 만든다(손님마다 그리지 않는다).
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { INVITE_TOTAL_STARS } from "@/lib/referral/invite-og";

export const runtime = "nodejs";
export const dynamic = "force-static";

const PRETENDARD = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/packages/pretendard/dist/public/static";

export async function GET() {
  const [display, bold, regular, joy] = await Promise.all([
    readFile(join(process.cwd(), "public/fonts/Cafe24Ssurround.otf")),
    fetch(`${PRETENDARD}/Pretendard-Bold.otf`).then((r) => r.arrayBuffer()),
    fetch(`${PRETENDARD}/Pretendard-Regular.otf`).then((r) => r.arrayBuffer()),
    readFile(join(process.cwd(), "public/byeolkong-joy.png"), "base64"),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#F6F5F2",
          position: "relative",
          overflow: "hidden",
          fontFamily: "Pretendard",
        }}
      >
        <div
          style={{
            position: "absolute",
            right: -60,
            top: 40,
            width: 620,
            height: 620,
            borderRadius: 9999,
            background: "#FBF1D6",
          }}
        />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            paddingLeft: 90,
            width: 700,
            position: "relative",
          }}
        >
          <div
            style={{
              display: "flex",
              alignSelf: "flex-start",
              background: "#E8DEF5",
              color: "#775CB0",
              fontSize: 30,
              fontWeight: 700,
              padding: "10px 24px",
              borderRadius: 9999,
            }}
          >
            친구 초대
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginTop: 34,
              fontFamily: "Cafe24Ssurround",
              fontSize: 76,
              lineHeight: 1.2,
              color: "#5A3E8C",
            }}
          >
            <div style={{ display: "flex" }}>친구가 보낸</div>
            <div style={{ display: "flex" }}>{`별 ${INVITE_TOTAL_STARS}개 선물`}</div>
          </div>
          <div style={{ display: "flex", marginTop: 26, fontSize: 34, color: "#726398" }}>
            별콩톡에 가입하면 바로 받아요
          </div>
          <div style={{ display: "flex", marginTop: 56, fontFamily: "Cafe24Ssurround", fontSize: 30, color: "#9F8AD0" }}>
            별콩톡
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse 안의 그림 */}
        <img
          src={`data:image/png;base64,${joy}`}
          alt=""
          width={440}
          height={440}
          style={{ position: "absolute", right: 70, top: 95, width: 440, height: 440, objectFit: "contain" }}
        />
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Cafe24Ssurround", data: display, weight: 400, style: "normal" },
        { name: "Pretendard", data: bold, weight: 700, style: "normal" },
        { name: "Pretendard", data: regular, weight: 400, style: "normal" },
      ],
    },
  );
}
