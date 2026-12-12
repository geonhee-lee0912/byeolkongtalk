"use client";

// 광고성 정보 수신 동의 체크칸(설계 §4-2). 🔴 비운 채로 시작한다. 이름은 "광고성 정보 수신 동의" 그대로 —
// "혜택 알림"·"마케팅 정보"·"정보 제공"으로 쓰면 동의가 무효다(pp.12–13). 기능 사용의 조건으로 걸지 않는다(애플 4.5.4).
export const AD_CONSENT_LABEL = "(선택) 광고성 정보 수신 동의 (앱 푸시)";
// 받을 광고 내용 — 지금 실제로 가는 광고 알림(lib/push/decide.ts PushKind 의 광고 3종: 아침 별 흐름 맛보기·하던 이야기 이어가기·
// 7·14일 깨우기)을 빠짐없이 적는다. 예전 글엔 이어가기·깨우기가 빠져 있었다(운영자 11-22 '동의 문구에 넣자').
// 생일 아침 운세·이벤트 소식은 아직 안 보내는 2차 종류지만 미리 적어 둔 그대로 둔다. 새 광고 종류를 만들면 여기에도 더할 것
export const AD_CONSENT_CONTENTS = "매일 아침 별 흐름 맛보기 · 하던 이야기 이어가기 · 오랜만의 안부 · 생일 아침 운세 · 이벤트 소식";
export const AD_CONSENT_HOW_TO_OFF = "언제든 마이의 알림 설정에서 끌 수 있어";
// 동의받을 때 알릴 것 — 쓰는 정보 · 보관 · 거부권(글자 그대로 — consent-copy.test.ts 가 잠근다). 목적은 이름('광고성 정보 수신 동의')과
// 받을 내용이 보이고, 동의 기록 보관 기간은 개인정보처리방침에 있다(운영자 12-12 한 줄로 줄임 — 11-22 알림-5-5A 에서).
// 개인정보처리방침 제3조의 "동의를 받아 처리" 항목과 같이 고칠 것
const AD_CONSENT_USED_INFO = "푸시 토큰 · 생년월일·태어난 시·성별 · 구독 상태 · 앱을 연 시각 · 최근 상담 시각과 종료 여부";
const AD_CONSENT_USE_NOTE = "동의 안 해도 서비스는 그대로야 · 끄거나 탈퇴하면 광고엔 더 안 써";

/** 동의받는 세 곳(체크칸 · 광고만 묻는 시트 · 알림 설정)이 같이 쓰는 두 줄. label 안에도 들어가서 span.
 *  howToOff — 끄는 법을 같은 줄 끝에 잇는다(알림 설정 화면 자체에선 뺀다) */
export function AdConsentUse({ howToOff = true }: { howToOff?: boolean }) {
  return (
    <>
      <span className="block text-11 text-text-light mt-1.5 leading-normal">
        <span className="font-bold text-eye-purple">쓰는 정보:</span> {AD_CONSENT_USED_INFO}
      </span>
      <span className="block text-11 text-text-light mt-1 leading-normal">
        {howToOff ? `${AD_CONSENT_USE_NOTE} · ${AD_CONSENT_HOW_TO_OFF}` : AD_CONSENT_USE_NOTE}
      </span>
    </>
  );
}

export default function AdConsentCheck({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="card mt-4 flex items-start gap-2.5 text-left cursor-pointer break-keep wrap-anywhere">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-[3px] w-[18px] h-[18px] shrink-0 accent-eye-purple"
      />
      <span>
        <span className="block text-13 font-bold">{AD_CONSENT_LABEL}</span>
        {/* 이름·받을 내용·끄는 법은 다 보여야 한다 — 줄이지 않고 '받을 내용' 표시로 읽는 순서만 잡는다(디자인 다듬기 알림 시트 ③, 운영자 11-22) */}
        <span className="block text-12 text-text-light mt-1.5 leading-relaxed">
          <span className="font-bold text-eye-purple">받을 내용</span> {AD_CONSENT_CONTENTS}
        </span>
        <AdConsentUse />
      </span>
    </label>
  );
}
