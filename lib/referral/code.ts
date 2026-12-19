/** 친구 초대 코드 — 링크(/invite/<코드>)와 초대 표시 쿠키에 쓰는 8글자 값. 회원 번호는 링크에 쓰지 않는다. */
export const REFERRAL_COOKIE = "byeolkong_ref";

// 헷갈리는 0·1·i·l·o 를 뺀 31글자
const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
const CODE_LENGTH = 8;
const CODE_RE = /^[23456789abcdefghjkmnpqrstuvwxyz]{8}$/;

/** 무작위 8글자 코드. 248(=31×8) 이상 바이트는 버려 `% 31` 치우침을 없앤다. */
export function generateReferralCode(): string {
  let out = "";
  while (out.length < CODE_LENGTH) {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    for (const b of bytes) {
      if (b >= 248) continue;
      out += ALPHABET[b % 31];
      if (out.length === CODE_LENGTH) break;
    }
  }
  return out;
}

export function isValidReferralCode(s: unknown): s is string {
  return typeof s === "string" && CODE_RE.test(s);
}

/** `document.cookie` 모양 문자열에 유효한 `byeolkong_ref=<코드>` 가 있으면 true */
export function hasReferralMarker(cookieString: string): boolean {
  for (const part of cookieString.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== REFERRAL_COOKIE) continue;
    if (isValidReferralCode(part.slice(eq + 1).trim())) return true;
  }
  return false;
}
