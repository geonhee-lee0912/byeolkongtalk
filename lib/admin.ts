// 어드민 권한 헬퍼.
// ADMIN_USER_IDS 환경변수에 콤마 구분으로 users.id (UUID) 들을 넣으면
// 그 유저들만 /admin 진입 가능. Phase 4 (d) 어드민 콘솔 활성화 전까지는
// 가드만 살아있고 사용처 없음 (setUserCookie 가 admin 토큰 발급은 이미 함).

import { cookies } from "next/headers";
import { verifyAdminToken } from "@/lib/auth-token";

const parseIds = (raw: string | undefined) =>
  (raw ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

const ADMIN_IDS = new Set(parseIds(process.env.ADMIN_USER_IDS));

// 집계에서만 빼는 사람(지인). 어드민 권한과 무관하다 — 권한 판정에 쓰지 말 것.
const EXCLUDED_IDS = new Set([
  ...ADMIN_IDS,
  ...parseIds(process.env.ANALYTICS_EXCLUDE_USER_IDS),
]);

const ADMIN_TOKEN_COOKIE = "byeolkong_admin_token";

export function isAdminUserId(userId: string | null | undefined): boolean {
  if (!userId) return false;
  return ADMIN_IDS.has(userId.toLowerCase());
}

export function adminCount(): number {
  return ADMIN_IDS.size;
}

/**
 * 애널리틱스/통계 집계에서 어드민(운영자)·지인 활동 제외용 PostgREST in-리스트.
 * `.not("user_id", "in", list)` 형태로 사용. 제외 목록이 비어있으면 null.
 */
export function adminExclusionList(): string | null {
  return EXCLUDED_IDS.size ? `(${[...EXCLUDED_IDS].join(",")})` : null;
}

/**
 * 집계 제외 목록(어드민 + 지인)을 uuid 배열로. RPC 인자용(`p_exclude uuid[]`).
 *
 * adminExclusionList() 는 PostgREST in-리스트 문자열을 만들지만 RPC 는 배열이 필요하다.
 * 빈 배열이면 SQL 쪽 `user_id <> all('{}')` 가 true 로 자연 동작하므로 호출부의 null 분기가
 * 사라진다 (문자열 버전은 빈 목록에서 null 을 반환해 `if (excl)` 분기가 필요했다).
 */
export function adminExclusionArray(): string[] {
  return [...EXCLUDED_IDS];
}

/**
 * 1차 화이트리스트 + 2차 HMAC 토큰 둘 다 검증. 둘 다 통과 못 하면 throw.
 */
export async function assertAdmin(
  userId: string | null | undefined
): Promise<void> {
  if (!isAdminUserId(userId)) {
    throw new AdminAccessError("not_in_whitelist");
  }
  const store = await cookies();
  const token = store.get(ADMIN_TOKEN_COOKIE)?.value;
  const tokenOk = await verifyAdminToken(userId, token);
  if (!tokenOk) {
    throw new AdminAccessError("admin_token_invalid");
  }
}

/**
 * boolean 반환 버전 (throw 없이). API 라우트에서 401/403 응답 분기용.
 */
export async function isAdminAuthorized(
  userId: string | null | undefined
): Promise<boolean> {
  if (!isAdminUserId(userId)) return false;
  const store = await cookies();
  const token = store.get(ADMIN_TOKEN_COOKIE)?.value;
  return verifyAdminToken(userId, token);
}

export class AdminAccessError extends Error {
  constructor(reason: string) {
    super(`Admin access denied: ${reason}`);
    this.name = "AdminAccessError";
  }
}

/** 순 기여마진 계산용 무료별 변동원가 가정치(₩/별). luna 후 극저라 보수적. 화면에 "가정" 라벨 표시. */
export const ASSUMED_FREE_STAR_COST_WON = 2;
