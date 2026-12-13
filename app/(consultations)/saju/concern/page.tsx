"use client";

// 사주톡 입구 — 홈에서 누른 칸(보여 주기만) → 고민 쓰기 → 누구 사주로 → (그 사람 사주) → 깊이 → 시작 → 사주판 펼치기 → 대화.
// 서버는 프로필 id 만 받고 사주를 직접 계산한다(POST /api/consultations/saju/start). 동의·별 차감도 그쪽.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import SajuBoard from "@/components/saju/SajuBoard";
import SajuIdentityRow, { sajuCaption } from "@/components/saju/SajuIdentityRow";
import BirthPromptButton from "@/components/saju/BirthPromptButton";
import DepthPicker from "@/components/saju/talk/DepthPicker";
import PartnerPicker, { type PartnerChoice } from "@/components/saju/talk/PartnerPicker";
import SafetyBanner from "@/components/safety/SafetyBanner";
import RechargeSheet from "@/components/upsell/RechargeSheet";
import Icon from "@/components/common/Icon";
import { BIRTH_PROMPT_SURFACE } from "@/lib/analytics/birth-prompt-surface";
import { RECHARGE_SOURCE } from "@/lib/analytics/recharge-source";
import { concernSafetyMatch } from "@/lib/sensitive-patterns";
import { handleConsentRequiredData } from "@/lib/consent/client";
import { purchaseRequest } from "@/lib/tarot/purchase-request";
import {
  SAJU_CONCERN_CARD,
  SAJU_CONCERN_KEY,
  clearSajuTalkDraft,
  readPendingSajuConcern,
  readSajuTalkDraft,
  saveSajuTalkDraft,
  sajuYearTitle,
} from "@/lib/saju/talk/entry";
import { SAJU_TALK_PRICE, type SajuTalkConcern, type SajuTalkDepth } from "@/lib/saju/talk/types";
import type { SajuResult } from "@/lib/saju/calc";

const MAX_LEN = 500;
/** 사주판이 펼쳐지는 시간 — 네 기둥이 450ms 간격으로 놓이고 잠깐 머문다 */
const REVEAL_MS = 2600;

interface Profile {
  id: string;
  displayName: string;
  relationType: string;
  isPrimary: boolean;
  birthDate: string | null;
  birthTime: string | null;
  saju: SajuResult | null;
}

interface StartResponse {
  id?: string;
  error?: string;
  code?: string;
  balance?: number;
  required?: number;
}

const LOGIN_NEXT = "/login?next=" + encodeURIComponent("/saju/concern");

export default function SajuTalkEntrancePage() {
  const router = useRouter();
  const [concern, setConcern] = useState<SajuTalkConcern | null>(null);
  const [text, setText] = useState("");
  const [depth, setDepth] = useState<SajuTalkDepth>("light");
  const [partner, setPartner] = useState<PartnerChoice>(undefined);
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [rechargeOpen, setRechargeOpen] = useState(false);
  // 시작이 끝난 뒤 — 사주판 펼치기
  const [reveal, setReveal] = useState<{ id: string; boards: SajuResult[] } | null>(null);
  // 더블탭이 같은 요청을 두 번 보내지 않게(state 는 다음 렌더에야 반영된다)
  const startingRef = useRef(false);

  const loadProfiles = useCallback(async () => {
    const d = await fetch("/api/profiles", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    setProfiles((d?.profiles ?? []) as Profile[]);
  }, []);

  useEffect(() => {
    const c = readPendingSajuConcern(sessionStorage);
    if (!c) {
      router.replace("/");
      return;
    }
    setConcern(c);
    // 충전하러 다녀왔으면 쓰던 고민·깊이·상대를 되살린다
    const draft = readSajuTalkDraft(sessionStorage, c);
    if (draft) {
      setText(draft.question);
      setDepth(draft.depth);
      setPartner(draft.partnerProfileId);
    }
    void (async () => {
      const me = await fetch("/api/auth/me", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (me && me.isAuthenticated === false) {
        router.replace(LOGIN_NEXT);
        return;
      }
      await loadProfiles();
      const b = await fetch("/api/stars/balance", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (b) setBalance(b.balance ?? 0);
    })();
  }, [router, loadProfiles]);

  // 사주판 펼치기가 끝나면 대화로
  useEffect(() => {
    if (!reveal) return;
    const t = setTimeout(() => router.replace(`/saju/reading?id=${reveal.id}`), REVEAL_MS);
    return () => clearTimeout(t);
  }, [reveal, router]);

  if (!concern || profiles === null) {
    return (
      <main className="flex flex-1 items-center justify-center px-5">
        <p className="text-text-light text-14">잠시만…</p>
      </main>
    );
  }

  if (reveal) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-5 py-10 w-full">
        {reveal.boards.map((b, i) => (
          <SajuBoard key={i} saju={b} compact reveal hideUnknownHour />
        ))}
        <p className="text-14 font-bold text-eye-purple animate-pulse-soft">별콩이가 사주판을 펼치는 중…</p>
      </main>
    );
  }

  const self = profiles.find((p) => p.isPrimary) ?? null;
  const selfReady = !!self && !!self.saju && !!self.birthDate;
  const card = SAJU_CONCERN_CARD[concern];
  const cost = SAJU_TALK_PRICE[depth];
  const trimmed = text.trim();
  const partnerNeeded = concern === "partner";
  const canStart = selfReady && trimmed.length >= 1 && (!partnerNeeded || partner !== undefined) && !submitting;
  const safety = concernSafetyMatch(text);

  // 충전 시트 — 상점에 다녀와도 쓴 것이 남게 먼저 임시 저장
  function openRecharge(c: SajuTalkConcern) {
    saveSajuTalkDraft(sessionStorage, { concern: c, question: text, depth, partnerProfileId: partner });
    setRechargeOpen(true);
  }

  async function handleStart() {
    if (!self || !concern || !canStart || startingRef.current) return;
    if (balance !== null && balance < cost) {
      openRecharge(concern);
      return;
    }
    startingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const { status, ok, data } = await purchaseRequest<StartResponse>("/api/consultations/saju/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId: self.id,
          partnerProfileId: partnerNeeded ? (partner ?? null) : undefined,
          concern,
          depth,
          question: trimmed,
        }),
      });
      if (status === 401) {
        router.push(LOGIN_NEXT);
        return;
      }
      if (status === 402) {
        if (typeof data.balance === "number") setBalance(data.balance);
        openRecharge(concern);
        return;
      }
      if (status === 410 && data.code === "SERVICE_CLOSED") {
        // 오류가 아니라 '아직 안 열렸다' — 별은 빠지지 않았다
        setClosed(true);
        return;
      }
      if (!ok || !data.id) {
        if (handleConsentRequiredData(status, data)) return;
        setError(startErrorKr(data.error));
        return;
      }
      sessionStorage.removeItem(SAJU_CONCERN_KEY);
      clearSajuTalkDraft(sessionStorage);
      const boards: SajuResult[] = [self.saju as SajuResult];
      if (partnerNeeded && typeof partner === "string") {
        const ps = await fetch("/api/profiles", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        const found = ((ps?.profiles ?? []) as Profile[]).find((p) => p.id === partner)?.saju;
        if (found) boards.push(found);
      }
      setReveal({ id: data.id, boards });
    } catch {
      // 끊김·시간 초과 — 서버엔 반영됐을 수 있다. 같은 고민을 다시 보내도 서버가 중복을 알아본다
      setError("연결이 흔들렸어. 잠시 후 다시 시도해줄래?");
    } finally {
      startingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center py-8 w-full animate-fade-in">
      <div className="w-full max-w-md mx-auto px-5 mb-4">
        <Link href="/" className="web-only text-12 text-text-light">
          뒤로
        </Link>
      </div>

      <div className="w-full max-w-md mx-auto px-5 mb-5 flex flex-col items-center">
        <Image src="/byeolkong-listen.png" alt="별콩이" width={88} height={88} priority />
        <h1 className="mt-3 font-display text-20 font-bold text-eye-purple text-center">어떤 고민을 풀어볼까?</h1>
      </div>

      {/* 홈에서 누른 칸 — 보여 주기만(다시 고르는 칩 없음) */}
      <div className="w-full max-w-md mx-auto px-5 mb-4">
        <div className="card p-3.5">
          <p className="text-14 font-bold text-eye-purple">{concern === "year" ? sajuYearTitle(new Date()) : card.label}</p>
          {card.hint && <p className="text-12 text-text-light mt-0.5">{card.hint}</p>}
        </div>
      </div>

      <div className="w-full max-w-md mx-auto px-5 flex flex-col gap-5">
        {/* 고민 쓰기 */}
        <section>
          <div className="relative bg-white rounded-2xl focus-within:ring-2 focus-within:ring-inset focus-within:ring-lilac-deep/50 transition-all">
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value.slice(0, MAX_LEN));
                if (error) setError(null);
              }}
              disabled={submitting}
              placeholder={"요즘 마음에 남는 일을 솔직하게 적어줘.\n상황, 사람, 내 마음... 뭐든 좋아"}
              className="w-full h-36 px-4 pt-3.5 pb-1.5 bg-transparent text-14 text-eye-purple leading-relaxed resize-none focus:outline-none placeholder:text-text-faint"
            />
            <div className="flex justify-end px-4 pb-2.5 text-11 text-text-light tabular-nums">
              {text.length} / {MAX_LEN}
            </div>
          </div>
          {safety && (
            <div className="mt-3">
              <SafetyBanner category={safety.category} severity={safety.severity} />
            </div>
          )}
        </section>

        {/* 누구 사주로 */}
        <section>
          <h2 className="text-13 font-bold text-eye-purple mb-2">누구 사주로 볼까</h2>
          {selfReady && self?.saju ? (
            <div className="card p-3 flex items-center gap-3">
              <SajuIdentityRow saju={self.saju} title="내 사주" caption={sajuCaption(self.saju, self)} />
            </div>
          ) : (
            <div className="card p-4 text-center">
              <p className="text-13 text-eye-purple mb-3">내 사주를 보려면 생일이 필요해</p>
              <BirthPromptButton
                surface={BIRTH_PROMPT_SURFACE.sajuTalk}
                loginNext="/saju/concern"
                className="btn btn-primary btn-md"
                onSaved={loadProfiles}
              >
                생일 알려주기
              </BirthPromptButton>
            </div>
          )}
        </section>

        {partnerNeeded && selfReady && (
          <section>
            <h2 className="text-13 font-bold text-eye-purple mb-2">그 사람 사주</h2>
            <PartnerPicker selfId={self?.id ?? null} value={partner} onChange={setPartner} disabled={submitting} />
          </section>
        )}

        {/* 깊이 */}
        <section>
          <h2 className="text-13 font-bold text-eye-purple mb-2">얼마나 깊이 볼까</h2>
          <DepthPicker concern={concern} value={depth} onChange={setDepth} disabled={submitting} />
        </section>

        {closed && (
          <p className="text-13 text-eye-purple text-center bg-lilac-soft/60 rounded-xl p-3">
            사주톡은 곧 열려. 조금만 기다려줘 — 별은 빠지지 않았어.
          </p>
        )}
        {error && <p className="text-12 text-red-500 text-center">{error}</p>}

        <button
          type="button"
          onClick={() => void handleStart()}
          disabled={!canStart}
          className="btn btn-primary btn-lg disabled:cursor-not-allowed"
        >
          {submitting ? (
            "별콩이 부르는 중…"
          ) : (
            <>
              <Icon name="star" size={16} className="inline align-[-2px] mr-1" />
              {cost}별로 시작하기
            </>
          )}
        </button>
        {balance !== null && (
          <p className="text-11 text-text-light text-right -mt-3 tabular-nums">내 별 {balance}</p>
        )}
      </div>

      {rechargeOpen && (
        <RechargeSheet
          open
          returnTo="/saju/concern"
          need={cost}
          balance={balance}
          source={RECHARGE_SOURCE.fortunePurchase}
          onClose={() => setRechargeOpen(false)}
        />
      )}
    </main>
  );
}

function startErrorKr(code: string | undefined): string {
  switch (code) {
    case "profile_not_found":
      return "사주를 찾을 수 없어. 생일을 다시 확인해줄래?";
    case "same_profile":
      return "나와 그 사람이 같은 사람이야. 다른 사람을 골라줄래?";
    case "invalid_question":
      return "고민은 500자까지 적을 수 있어.";
    default:
      return "시작이 안 됐어. 잠시 후 다시 시도해줄래?";
  }
}
