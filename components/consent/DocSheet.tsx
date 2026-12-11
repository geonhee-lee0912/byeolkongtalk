"use client";

// 동의 화면의 '보기' — 문서를 페이지 이동 없이 시트로 연다(이동하면 동의 화면을 빠져나간다, 설계 §6-1).
// 본문은 /terms·/privacy 페이지와 같은 컴포넌트(components/legal). 시트 판이 스스로 스크롤한다(공통 Sheet 기본 판).
import Sheet from "@/components/common/Sheet";
import OverlayCloseButton from "@/components/common/OverlayCloseButton";
import TermsBody from "@/components/legal/TermsBody";
import PrivacyBody from "@/components/legal/PrivacyBody";
import SensitiveConsentBody from "@/components/legal/SensitiveConsentBody";

export type ConsentDoc = "terms" | "privacy" | "sensitive";

const TITLE: Record<ConsentDoc, string> = {
  terms: "이용약관",
  privacy: "개인정보처리방침",
  sensitive: "민감정보 처리 동의서",
};

/** 동의 화면(ConsentGate z) 위 — 거부 시트와 같은 높이, 확인창(Dialog 105)·결과 통지(110)보다 아래 */
export const CONSENT_SHEET_Z = 102;

export default function DocSheet({ doc, onClose }: { doc: ConsentDoc; onClose: () => void }) {
  return (
    <Sheet label={TITLE[doc]} onClose={onClose} z={CONSENT_SHEET_Z}>
      <h2 className="font-display text-17 text-eye-purple text-center mb-4">{TITLE[doc]}</h2>
      {doc === "terms" && <TermsBody />}
      {doc === "privacy" && <PrivacyBody />}
      {doc === "sensitive" && <SensitiveConsentBody />}
      <OverlayCloseButton className="btn btn-secondary btn-lg mt-6">닫기</OverlayCloseButton>
    </Sheet>
  );
}
