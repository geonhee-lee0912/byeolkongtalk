"use client";

// 사주톡 ② 풀이 고르기 — 타로 리딩 방법 고르기(SpreadPicker)와 같은 화면(사주톡 타로 흐름 12-13).
// 고민(①에서 넘어온 임시 저장) · 누구 사주로 · 풀이 깊이 → 고르면 아래 버튼 → 별 확인 시트 → 시작 → 바로 대화(펼치기 장면 없음).
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SajuIdentityRow, { sajuCaption } from "@/components/saju/SajuIdentityRow";
import BirthPromptButton from "@/components/saju/BirthPromptButton";
import DepthPicker from "@/components/saju/talk/DepthPicker";
import PartnerPicker, { type PartnerChoice } from "@/components/saju/talk/PartnerPicker";
import { SajuConcernIcon, sajuConcernTitle } from "@/components/saju/talk/SajuConcernCard";
import StarConfirmModal from "@/components/common/StarConfirmModal";
import RechargeSheet from "@/components/upsell/RechargeSheet";
import Icon from "@/components/common/Icon";
import { BIRTH_PROMPT_SURFACE } from "@/lib/analytics/birth-prompt-surface";
import { RECHARGE_SOURCE } from "@/lib/analytics/recharge-source";
import { handleConsentRequiredData } from "@/lib/consent/client";
import { purchaseRequest } from "@/lib/tarot/purchase-request";
import {
  SAJU_CONCERN_KEY,
  SAJU_TALK_MIN_LEN,
  clearSajuTalkDraft,
  readPendingSajuConcern,
  readSajuTalkDraft,
  saveSajuTalkDraft,
} from "@/lib/saju/talk/entry";
import { SAJU_TALK_PRICE, depthLabel, type SajuTalkConcern, type SajuTalkDepth } from "@/lib/saju/talk/types";
import type { SajuResult } from "@/lib/saju/calc";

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

const LOGIN_NEXT = "/login?next=" + encodeURIComponent("/saju/pick");

export default function SajuPickPage() {
  const router = useRouter();
  const [concern, setConcern] = useState<SajuTalkConcern | null>(null);
  const [question, setQuestion] = useState("");
  const [depth, setDepth] = useState<SajuTalkDepth | null>(null);
  const [partner, setPartner] = useState<PartnerChoice>(undefined);
  // 혼자 보는 고민 — 누구 사주로 볼지. 없으면 내 사주
  const [subject, setSubject] = useState<string | undefined>(undefined);
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rechargeOpen, setRechargeOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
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
    // 고민은 ①에서 쓴다 — 임시 저장이 없거나 짧으면 ①로
    const draft = readSajuTalkDraft(sessionStorage, c);
    if (!draft || draft.question.trim().length < SAJU_TALK_MIN_LEN) {
      router.replace("/saju/concern");
      return;
    }
    setConcern(c);
    setQuestion(draft.question);
    setDepth(draft.depth);
    setPartner(draft.partnerProfileId);
    setSubject(draft.subjectProfileId);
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

  // 고른 것이 바뀔 때마다 임시 저장 — 충전하러 다녀오거나 고민을 고치러 ①에 갔다 와도 남게
  useEffect(() => {
    if (!concern) return;
    saveSajuTalkDraft(sessionStorage, { concern, question, depth, partnerProfileId: partner, subjectProfileId: subject });
  }, [concern, question, depth, partner, subject]);

  if (!concern || profiles === null) {
    return (
      <main className="flex flex-1 items-center justify-center px-5">
        <p className="text-text-light text-14">잠시만…</p>
      </main>
    );
  }

  const self = profiles.find((p) => p.isPrimary) ?? null;
  const selfReady = !!self && !!self.saju && !!self.birthDate;
  const partnerNeeded = concern === "partner";
  // 혼자 보는 고민에서 다른 사람을 골랐으면 깊이 이름을 '그 사람' 쪽으로
  const subjectIsSelf = partnerNeeded || !subject || subject === self?.id;
  const ready = selfReady && depth !== null && (!partnerNeeded || partner !== undefined);
  const cost = depth ? SAJU_TALK_PRICE[depth] : 0;
  const now = new Date();

  async function handleStart() {
    if (!self || !concern || !depth || startingRef.current) return;
    startingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const { status, ok, data } = await purchaseRequest<StartResponse>("/api/consultations/saju/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // '그 사람이랑 나'는 늘 내 사주 + 상대. 혼자 보는 고민은 고른 사람(기본 내 사주)
          profileId: partnerNeeded ? self.id : (subject ?? self.id),
          partnerProfileId: partnerNeeded ? (partner ?? null) : undefined,
          concern,
          depth,
          question: question.trim(),
        }),
      });
      if (status === 401) {
        router.push(LOGIN_NEXT);
        return;
      }
      if (status === 402) {
        if (typeof data.balance === "number") setBalance(data.balance);
        setConfirmOpen(false);
        setRechargeOpen(true);
        return;
      }
      setConfirmOpen(false);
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
      router.replace(`/saju/reading?id=${data.id}`);
    } catch {
      // 끊김·시간 초과 — 서버엔 반영됐을 수 있다. 같은 고민을 다시 보내도 서버가 중복을 알아본다
      setConfirmOpen(false);
      setError("연결이 흔들렸어. 잠시 후 다시 시도해줄래?");
    } finally {
      startingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center pb-8 has-[.cta-dock]:pb-0 w-full animate-fade-in break-keep break-words text-pretty">
      {/* 뒤로 — 고민 적기(①)로. 앱에선 위 헤더 ‹ 와 겹쳐 숨긴다(web-only, 운영자 12-13) */}
      <div className="web-only w-full max-w-md mx-auto px-3 pt-2 -mb-3">
        <Link
          href="/saju/concern"
          aria-label="뒤로"
          className="h-11 w-11 flex items-center justify-center text-eye-purple"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
      </div>

      {/* 제목 — 타로 리딩 방법 고르기와 같은 자리·크기(20/13) */}
      <div className="w-full max-w-md mx-auto px-5 flex flex-col items-center mt-5 mb-5">
        <h1 className="font-display text-20 text-eye-purple text-center text-balance">너의 고민을 사주로 풀어 줄게</h1>
        <p className="text-13 text-text-light text-center mt-1">누구 사주로, 얼마나 깊이 볼지 골라봐</p>
      </div>

      {/* 고민 — 밤 카드(타로와 같다). 묶음 사이는 32px — 서로 다른 걸 묻는 칸이라 띄운다(운영자 12-13) */}
      <div className="w-full max-w-md mx-auto px-5 mb-8">
        <div className="card-night">
          <div className="flex items-center gap-2 mb-2">
            <SajuConcernIcon concern={concern} size={22} at={now} />
            <span className="text-13 font-bold text-gold-soft">{sajuConcernTitle(concern, now)}</span>
          </div>
          <p className="text-13 text-white/75 leading-relaxed line-clamp-3">{question}</p>
          <div className="flex justify-end mt-1 -mb-1">
            <Link
              href="/saju/concern"
              className="inline-flex items-center gap-0.5 py-1 text-11 font-medium text-white/45 hover:text-white/70 transition-colors"
            >
              고민 다시 적기
              <Icon name="chev_r" size={10} />
            </Link>
          </div>
        </div>
      </div>

      {/* '그 사람이랑 나'는 내 사주와 같이 볼 사람을 칸을 나눠 보여준다 — 한 목록처럼 보여 상대를 골라야 하는 줄 몰랐다(운영자 12-13) */}
      <Divider>{partnerNeeded ? "내 사주" : "누구 사주로 볼까"}</Divider>
      <div className="w-full max-w-md mx-auto px-5 mb-8 flex flex-col gap-2.5">
        {selfReady && self?.saju ? (
          partnerNeeded ? (
            <div className="card p-3 flex items-center gap-3">
              <SajuIdentityRow saju={self.saju} title="내 사주" caption={sajuCaption(self.saju, self)} />
            </div>
          ) : (
            // 혼자 보는 고민도 누구 사주로 볼지 고른다 — 내 사주가 맨 위·기본, 새로 넣기도(운영자 12-13)
            <PartnerPicker
              includeSelf
              selfId={self.id}
              value={subject ?? self.id}
              onChange={(v) => {
                if (typeof v === "string") setSubject(v);
              }}
              disabled={submitting}
            />
          )
        ) : (
          <div className="card p-4 text-center">
            <p className="text-13 text-eye-purple mb-3">내 사주를 보려면 생일이 필요해</p>
            <BirthPromptButton
              surface={BIRTH_PROMPT_SURFACE.sajuTalk}
              loginNext="/saju/pick"
              className="btn btn-primary btn-md"
              onSaved={loadProfiles}
            >
              생일 알려주기
            </BirthPromptButton>
          </div>
        )}
      </div>

      {partnerNeeded && selfReady && (
        <>
          <Divider>같이 볼 사람</Divider>
          <div className="w-full max-w-md mx-auto px-5 mb-8">
            <PartnerPicker selfId={self?.id ?? null} value={partner} onChange={setPartner} disabled={submitting} />
          </div>
        </>
      )}

      <Divider>풀이 깊이 고르기</Divider>
      <div className="w-full max-w-md mx-auto px-5">
        <DepthPicker concern={concern} subjectIsSelf={subjectIsSelf} value={depth} onChange={setDepth} disabled={submitting} />
      </div>

      {(closed || error) && (
        <div className="w-full max-w-md mx-auto px-5 mt-4">
          {closed && (
            <p className="text-13 text-eye-purple text-center bg-lilac-soft/60 rounded-xl p-3">
              사주톡은 곧 열려. 조금만 기다려줘 — 별은 빠지지 않았어.
            </p>
          )}
          {error && <p className="text-12 text-red-500 text-center">{error}</p>}
        </div>
      )}

      {/* 시작 버튼 — 고르면 아래 탭 바로 위에 붙어 나타난다(타로와 같다). 누르면 별 확인 시트.
          깊이만 고르고 같이 볼 사람을 안 골랐으면 버튼 자리에 그걸 알려준다(눌러도 아무 일 없어 보였다) */}
      {selfReady && depth && (
        <>
          <div aria-hidden className="grow min-h-2" />
          <div className="cta-dock sticky z-30 bottom-[calc(4rem+env(safe-area-inset-bottom))] w-full max-w-md mx-auto px-5 py-3 bg-cream shadow-float-up animate-fade-in">
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              disabled={submitting || !ready}
              className="btn btn-primary btn-lg"
            >
              {ready ? `${depthLabel(concern, depth, subjectIsSelf)}로 풀이 시작하기` : "같이 볼 사람을 골라줘"}
            </button>
          </div>
        </>
      )}

      {confirmOpen && depth && (
        <StarConfirmModal
          spreadLabel={depthLabel(concern, depth, subjectIsSelf)}
          cost={cost}
          balance={balance}
          loading={false}
          surface={RECHARGE_SOURCE.fortunePurchase}
          busy={submitting}
          confirmLabel={submitting ? "별콩이 부르는 중…" : undefined}
          onConfirm={() => void handleStart()}
          onCharge={() => {
            setConfirmOpen(false);
            setRechargeOpen(true);
          }}
          onClose={() => {
            if (!startingRef.current) setConfirmOpen(false);
          }}
        />
      )}
      {/* 🔴 닫혀 있으면 마운트하지 않는다 — 시트는 마운트만으로 토스 SDK 초기화가 돈다 */}
      {rechargeOpen && (
        <RechargeSheet
          open
          returnTo="/saju/pick"
          need={cost}
          balance={balance}
          source={RECHARGE_SOURCE.fortunePurchase}
          onClose={() => setRechargeOpen(false)}
        />
      )}
    </main>
  );
}

function Divider({ children }: { children: string }) {
  return (
    <div className="w-full max-w-md mx-auto px-5 mb-4 flex items-center gap-3">
      <span className="flex-1 h-px bg-lilac-mid/30" />
      <span className="text-11 font-bold text-text-light tracking-[0.15em]">{children}</span>
      <span className="flex-1 h-px bg-lilac-mid/30" />
    </div>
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
