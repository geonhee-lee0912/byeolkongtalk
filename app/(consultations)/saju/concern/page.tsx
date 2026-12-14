"use client";

// 사주톡 ① 고민 적기 — 타로 /concern 과 같은 화면(사주톡 타로 흐름 12-13). 홈에서 누른 칸(보여 주기만) → 고민 쓰기 → ② 풀이 고르기(/saju/pick).
// 쓴 고민은 임시 저장(SAJU_TALK_DRAFT_KEY)으로 넘긴다 — ②에서 누구 사주·깊이를 고르고 별 확인 시트에서 시작한다.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SafetyBanner from "@/components/safety/SafetyBanner";
import ConcernChatPanel from "@/components/consult/ConcernChatPanel";
import SajuConcernCard from "@/components/saju/talk/SajuConcernCard";
import { concernSafetyMatch } from "@/lib/sensitive-patterns";
import {
  readPendingSajuConcern,
  readSajuTalkDraft,
  saveSajuTalkDraft,
  SAJU_TALK_MAX_LEN,
  SAJU_TALK_MIN_LEN,
  type SajuTalkDraft,
} from "@/lib/saju/talk/entry";
import type { SajuTalkConcern } from "@/lib/saju/talk/types";

const LOGIN_NEXT = "/login?next=" + encodeURIComponent("/saju/concern");

export default function SajuConcernPage() {
  const router = useRouter();
  const [concern, setConcern] = useState<SajuTalkConcern | null>(null);
  const [text, setText] = useState("");
  // ②에서 골랐던 깊이·상대 — 고민을 고치러 돌아와도 잃지 않게 들고만 있는다
  // ②에서 고른 깊이·상대·누구 사주 — '고민 다시 적기'로 왔다 돌아가도 남게(Codex 리뷰 #156)
  const [kept, setKept] = useState<Pick<SajuTalkDraft, "depth" | "partnerProfileId" | "subjectProfileId">>({
    depth: null,
    partnerProfileId: undefined,
  });
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const c = readPendingSajuConcern(sessionStorage);
    if (!c) {
      router.replace("/");
      return;
    }
    setConcern(c);
    // ②에서 '고민 다시 적기'로 왔거나 충전하러 다녀왔으면 쓰던 것을 되살린다
    const draft = readSajuTalkDraft(sessionStorage, c);
    if (draft) {
      setText(draft.question);
      setKept({ depth: draft.depth, partnerProfileId: draft.partnerProfileId, subjectProfileId: draft.subjectProfileId });
    }
  }, [router]);

  if (!concern) {
    return (
      <main className="flex flex-1 items-center justify-center px-5">
        <p className="text-text-light text-14">잠시만…</p>
      </main>
    );
  }

  const len = text.trim().length;
  const canProceed = len >= SAJU_TALK_MIN_LEN && !checking;
  const safety = concernSafetyMatch(text);

  async function handleNext() {
    if (!concern || !canProceed) return;
    saveSajuTalkDraft(sessionStorage, { concern, question: text.trim(), ...kept });
    // 로그인은 여기서 확인한다 — 다음 화면이 내 사주를 불러온다(비로그인은 로그인 뒤 이 화면으로, 쓴 글은 임시 저장에 남는다)
    setChecking(true);
    const me = await fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    setChecking(false);
    if (me && me.isAuthenticated === false) {
      router.push(LOGIN_NEXT);
      return;
    }
    router.push("/saju/pick");
  }

  return (
    <main className="flex flex-1 flex-col items-center pt-5 pb-8 w-full animate-fade-in">
      {/* 제목 — 타로 고민 적기와 같은 자리·크기(20/13) */}
      <div className="w-full max-w-md mx-auto px-5 mb-5 flex flex-col items-center">
        <h1 className="font-display text-20 text-eye-purple text-center">어떤 고민이야?</h1>
        <p className="text-13 text-text-light text-center mt-1">편하게 말해줘. 별콩이가 사주로 같이 볼게</p>
      </div>

      {/* 홈에서 누른 칸 — 보여 주기만(바꾸려면 뒤로 → 홈) */}
      <div className="w-full max-w-md mx-auto px-5 mb-5">
        <SajuConcernCard concern={concern} />
      </div>

      <ConcernChatPanel value={text} onChange={setText} maxLen={SAJU_TALK_MAX_LEN} />

      {safety && (
        <div className="w-full max-w-md mx-auto px-5 -mt-3 mb-3">
          <SafetyBanner category={safety.category} severity={safety.severity} />
        </div>
      )}

      <div className="w-full max-w-md mx-auto px-5 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={() => void handleNext()}
          disabled={!canProceed}
          className="btn btn-primary btn-lg disabled:cursor-not-allowed"
        >
          {len < SAJU_TALK_MIN_LEN ? `${SAJU_TALK_MIN_LEN}자 이상 적어줘` : "사주 풀이 고르러 가기"}
        </button>
        {/* 앱에선 위 헤더 ‹ 와 겹쳐 숨긴다(web-only) — 타로 고민 적기와 같다 */}
        <Link href="/" className="web-only btn btn-text btn-lg">
          뒤로
        </Link>
      </div>
    </main>
  );
}
