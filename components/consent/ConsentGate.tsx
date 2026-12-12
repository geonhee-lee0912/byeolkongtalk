"use client";

// 동의 화면(설계 §6-1) — 전체 화면, 닫기 없음. 웹·앱 같은 화면이고 헤더·하단 탭(z-50·40)과 다른 시트(80·90) 위에 덮는다.
// AuthBootstrap 이 /api/auth/me 의 consentRequired 가 있고 허용 목록 밖 화면일 때 그린다(lib/consent/client isGateExemptPath).
// '보기'는 문서 시트(DocSheet), '동의하지 않으려면'은 거부 시트(RefusalSheet) — 둘 다 페이지 이동 없이 이 위에 뜬다.
// 저장은 POST /api/consent: 필수 3개는 늘 같이 보낸다(서버가 다시 확인). 광고는 기존 체크칸 그대로(AdConsentCheck — 문구 잠금 테스트 있음).
// 광고 동의가 새로 생기면 서버가 준 결과 통지(adNotice)를 알림 켜기 시트와 같은 창으로 보인 뒤 끝낸다.
import { useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { REQUIRED_ITEMS } from "@/lib/consent/versions";
import type { ConsentContext } from "@/lib/consent/client";
import AdConsentCheck from "@/components/push/AdConsentCheck";
import AdConsentNotice, { type ConsentNotice } from "@/components/push/AdConsentNotice";
import { useOverlayEntry } from "@/components/common/use-overlay-entry";
import DocSheet, { type ConsentDoc } from "./DocSheet";
import RefusalSheet from "./RefusalSheet";

/** 헤더(50)·하단 탭(40)·시트(80~90) 위, 문서·거부 시트(102)·확인창(105~)·결과 통지(110) 아래 */
export const CONSENT_GATE_Z = 100;

const FAIL = "잘 안 됐어. 한 번 더 눌러 줄래?";

// 약관 체크 아래 굵은 요약(설계 D20 — 중요한 내용은 링크만으로 설명한 게 안 된다)
const TERMS_SUMMARY = [
  "답은 생성형 AI가 만들고, 결과를 보증하지 않아",
  "쓰지 않은 유료 별은 환불받을 수 있어",
  "AI 우회·탈옥 시도, 불법·혐오 내용 유도, 다른 사람 사칭은 금지야",
  "약관이 바뀌면 미리 알리고, 동의하지 않으면 해지할 수 있어",
];

// 기존 회원에게만 — 이번 개정의 주요 변경
const TERMS_CHANGES = [
  "AI 상담 조항이 생겼어 — 답은 생성형 AI가 만들어",
  "쓰지 않은 유료 별은 결제일부터 5년 안에 환불받을 수 있어",
  "상담 대화 같은 민감정보는 따로 동의를 받아",
];

function noop() {}

function CheckRow({
  checked,
  onChange,
  disabled,
  label,
  strong,
  onView,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled: boolean;
  label: string;
  strong?: boolean;
  onView?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2">
      <label className="flex flex-1 items-start gap-2.5 text-left cursor-pointer">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-[3px] w-[18px] h-[18px] shrink-0 accent-eye-purple"
        />
        <span className="flex-1">
          <span className={`block ${strong ? "text-15 font-bold" : "text-13 font-bold"} text-eye-purple`}>{label}</span>
          {children}
        </span>
      </label>
      {onView && (
        <button type="button" onClick={onView} className="shrink-0 text-12 text-text-light underline underline-offset-2 pt-0.5">
          보기
        </button>
      )}
    </div>
  );
}

export default function ConsentGate({
  context,
  onComplete,
  onSignedOut,
}: {
  context: ConsentContext;
  /** 저장(과 결과 통지 확인)을 마쳤다 — 부르는 쪽이 동의 상태를 지운다 */
  onComplete: () => void;
  /** 거부 시트에서 가입 취소(탈퇴)를 마쳤다 */
  onSignedOut: () => void;
}) {
  const router = useRouter();
  const [age14, setAge14] = useState(false);
  const [terms, setTerms] = useState(false);
  const [sensitive, setSensitive] = useState(false);
  const [ad, setAd] = useState(false); // 🔴 광고는 비운 채로 시작한다
  const [doc, setDoc] = useState<ConsentDoc | null>(null);
  const [refusalOpen, setRefusalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<ConsentNotice | null>(null);

  // 뒤 화면 스크롤 잠금 · ESC/안드로이드 뒤로 버튼은 소비만(닫기 없음)
  useOverlayEntry(noop, false, CONSENT_GATE_Z);

  const showAd = !context.adConsented;
  const allRequired = age14 && terms && sensitive;
  const all = allRequired && (!showAd || ad);

  function toggleAll(v: boolean) {
    setAge14(v);
    setTerms(v);
    setSensitive(v);
    if (showAd) setAd(v);
  }

  async function submit() {
    if (!allRequired || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: [...REQUIRED_ITEMS], ad: showAd && ad }),
      }).catch(() => null);
      if (res?.status === 401) {
        // 세션이 풀렸다 — 다시 로그인하면 돌아와서 이 화면을 다시 본다(/login 은 동의 화면 밖)
        router.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }
      if (!res?.ok) {
        setError(res?.status === 400 ? "필수 항목에 모두 동의해 줘" : FAIL);
        return;
      }
      const d = (await res.json().catch(() => ({}))) as { adNotice?: ConsentNotice | null };
      if (d.adNotice) setNotice(d.adNotice);
      else onComplete();
    } finally {
      setBusy(false);
    }
  }

  if (typeof document === "undefined") return null;
  // 저장 뒤 광고 동의 결과 통지 — [확인]으로 닫으면 끝(법정 통지라 바깥 누르기로 닫지 않는다)
  if (notice) return <AdConsentNotice notice={notice} onClose={onComplete} />;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="약관 동의"
      className="fixed inset-0 bg-cream overflow-y-auto overscroll-contain animate-fade-in"
      style={{ zIndex: CONSENT_GATE_Z }}
    >
      <div className="w-full max-w-md mx-auto px-5 pt-[max(env(safe-area-inset-top),32px)] pb-[max(env(safe-area-inset-bottom),32px)] break-keep wrap-anywhere">

        <div className="text-center mb-5">
          <h1 className="font-display text-22 text-eye-purple text-balance">별콩톡을 시작하기 전에</h1>
          <p className="mt-1.5 text-13 text-text-light">서비스를 쓰려면 아래 내용에 동의해 줘</p>
        </div>

        {!context.isNewMember && context.termsChanged && (
          <div className="card-inner mb-5">
            <p className="text-14 font-bold text-eye-purple">약관이 바뀌었어</p>
            <ul className="mt-1.5 list-disc pl-4 space-y-0.5 text-12 text-text-light leading-relaxed">
              {TERMS_CHANGES.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setDoc("terms")}
              className="mt-2 text-12 font-bold text-accent underline underline-offset-2"
            >
              바뀐 내용 보기
            </button>
          </div>
        )}

        <div className="card">
          <CheckRow checked={all} onChange={toggleAll} disabled={busy} label="전체 동의 (선택 포함)" strong />
          <div className="my-3 h-px bg-lilac-soft" />
          <div className="space-y-4">
            <CheckRow checked={age14} onChange={setAge14} disabled={busy} label="(필수) 만 14세 이상이야" />
            <CheckRow
              checked={terms}
              onChange={setTerms}
              disabled={busy}
              label="(필수) 이용약관 동의"
              onView={() => setDoc("terms")}
            >
              {/* 굵게 — 중요한 내용은 눈에 띄게 직접 보여야 설명한 것이 된다(설계 D20) */}
              <span className="block mt-1 space-y-0.5 text-12 font-bold text-text-light leading-relaxed">
                {TERMS_SUMMARY.map((t) => (
                  <span key={t} className="flex gap-1.5">
                    <span aria-hidden>·</span>
                    <span>{t}</span>
                  </span>
                ))}
              </span>
            </CheckRow>
            <CheckRow
              checked={sensitive}
              onChange={setSensitive}
              disabled={busy}
              label="(필수) 민감정보 처리 동의"
              onView={() => setDoc("sensitive")}
            >
              <span className="block mt-1 text-12 text-text-light leading-relaxed">
                상담 중 적은 마음·건강 이야기를 상담과 위기 안내에 써. 동의하지 않으면 서비스를 쓸 수 없어.
              </span>
            </CheckRow>
          </div>
        </div>

        {showAd && <AdConsentCheck checked={ad} onChange={setAd} disabled={busy} />}

        {/* 개인정보 처리 안내는 체크가 아니라 고지(계약 이행 처리는 동의 대신 고지) — 국외 이전도 처리방침 공개로 갈음(제28조의8 ①3호) */}
        <div className="mt-4 px-1">
          <button
            type="button"
            onClick={() => setDoc("privacy")}
            className="text-12 text-text-light underline underline-offset-2"
          >
            개인정보처리방침
          </button>
        </div>

        <button
          type="button"
          disabled={!allRequired || busy}
          onClick={() => void submit()}
          className="btn btn-primary btn-lg mt-6"
        >
          동의하고 시작하기
        </button>
        {error && <p className="mt-2 text-12 text-text-light text-center">{error}</p>}
        <div className="mt-2 flex justify-center">
          <button
            type="button"
            disabled={busy}
            onClick={() => setRefusalOpen(true)}
            className="btn btn-text btn-md text-13 text-text-light"
          >
            동의하지 않으려면
          </button>
        </div>
      </div>

      {doc && <DocSheet doc={doc} onClose={() => setDoc(null)} />}
      {refusalOpen && (
        <RefusalSheet context={context} onClose={() => setRefusalOpen(false)} onSignedOut={onSignedOut} />
      )}
    </div>,
    document.body,
  );
}
