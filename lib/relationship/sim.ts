// lib/relationship/sim.ts — 시뮬 엔진 순수 헬퍼 + 판 메타 타입. 라우트에서 조립.
import { SIM_FREE_RUNWAY, SIM_HOOK_INTERVAL_DAYS } from "./types";

/** reading.saju_data 에 부속되는 시뮬 판 메타(스펙 §8 — 기존 saju_data 패턴 재사용). */
export interface SimMeta {
  situationId: string;
  userContext: string | null; // ①-b 라이트 컨텍스트(없으면 null)
  phase: "stage" | "debriefed";
  insight?: string; // 디브리핑 통찰(축약 저장, 선택)
  sendMessage?: string; // 💌 보낼 말
  /** 판 자금원 — 무료 런웨이/훅/유료. 게이팅·측정 소스(스펙 §3·§6). 없으면 레거시=paid 취급. */
  funding?: "runway" | "hook" | "paid";
}

/** 화면 표시용 — [SEND:...]·[PORTRAIT:...] 마커 제거 + 여백 정리. */
export function stripSimMarkers(text: string): string {
  return text
    .replace(/\[SEND:[^\]]*\]/g, "")
    .replace(/\[PORTRAIT:[^\]]*\]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** 상대 성격 서술에 피드백 노트를 불릿 한 줄로 append. 빈 기존값·공백 안전.
 *  시뮬 교정(👎 실제론 ~해 / 👍 이런 면이 걔다워)이 personality 로 누적되는 통로 —
 *  프로필 화면에도 그대로 노출되므로 서술형으로 쌓는다(스펙 2026-08-07). */
export function appendPersonalityNote(existing: string | null, note: string): string {
  const clean = note.trim();
  const base = (existing ?? "").trim();
  if (!clean) return base;
  return base ? `${base}\n· ${clean}` : `· ${clean}`;
}

/** 밤 무대 프레임 고지(결정적 별콩이 노트). POST /sim 생성 시 시드 + GET 재진입 시 재구성 — 단일 원천. */
export function buildSimFrame(relLabel: string, situationLabel: string): string {
  return `여긴 네 마음속 ${relLabel} 인형이 서는 무대야 — 네가 알려준 설명으로 그렸지, 진짜 걔는 아니야. "${situationLabel}" 상황을 편하게 연습해봐. 인형이 실제 걔랑 다르면 대사 밑 👍👎로 알려주면 내가 더 걔답게 만들어줄게. 무슨 말을 할지 막히면 아래 '답변 추천'을, 충분히 해봤으면 '마무리'를 눌러 정리하면 돼.`;
}

/** 판 자금원 결정(서버 게이트). runwayUsed=이 관계의 기존 runway 판 수, hookLastAt=이 유저의 최근 hook 판 시각.
 *  런웨이 소진 전=runway / 소진 후 7일 롤링 지났으면 hook / 아니면 paid. 순수 함수(라우트가 쿼리 주입). */
export function resolveFunding(args: {
  runwayUsed: number;
  hookLastAt: string | null;
  now: Date;
}): "runway" | "hook" | "paid" {
  if (args.runwayUsed < SIM_FREE_RUNWAY) return "runway";
  if (!args.hookLastAt) return "hook";
  const elapsedDays = (args.now.getTime() - new Date(args.hookLastAt).getTime()) / 86_400_000;
  return elapsedDays >= SIM_HOOK_INTERVAL_DAYS ? "hook" : "paid";
}

/** 허브 시뮬 카드의 회수 표기(쿼트 기반). runwayLabel = 남은 무료 판(소진 시 null),
 *  weeklyLabel = "주 1회 무료"(항상), weeklyAvailable = 이번 주 무료 미사용 여부(true=선명/false=흐릿).
 *  쿼트 없으면 null(로딩/미선택). */
export function simCount(
  q: { funding: "runway" | "hook" | "paid"; cost: number; runwayRemaining: number; weeklyAvailable: boolean } | null
): { runwayLabel: string | null; weeklyLabel: string; weeklyAvailable: boolean } | null {
  if (!q) return null;
  return {
    runwayLabel: q.runwayRemaining > 0 ? `무료 ${q.runwayRemaining}회 남음` : null,
    weeklyLabel: "주 1회 무료",
    weeklyAvailable: q.weeklyAvailable,
  };
}
