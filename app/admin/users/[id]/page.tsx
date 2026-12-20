// app/admin/users/[id]/page.tsx — 사용자 상세.
import Link from "next/link";
import { identityHash } from "@/lib/auth/identity-hash";
import { getUserIdentities, primaryIdentity, type UserIdentity } from "@/lib/auth/user-identity";
import { getServiceSupabase } from "@/lib/supabase";
import { UserActions } from "@/components/admin/UserActions";
import { PopupSend } from "@/components/admin/PopupSend";
import { notFound } from "next/navigation";
import { fortuneConfigFromTag } from "@/lib/fortune/types";
import LoadFailed from "@/components/admin/LoadFailed";
import { CONSENT_EFFECTIVE_AT, REQUIRED_ITEMS } from "@/lib/consent/versions";
import { itemStatus, latestByItem, screenLabel, type ConsentRecord } from "@/lib/admin/consent-status";

const ITEM_LABEL = { age14: "만 14세", terms: "이용약관", sensitive: "민감정보" } as const;
const kst = (iso: string) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });

function readingTitle(emotionTag: string | null, consultationType: string): string {
  const fc = fortuneConfigFromTag(emotionTag);
  if (fc) return fc.label;
  return emotionTag ?? "고민 상담";
}

export const dynamic = "force-dynamic";

export default async function AdminUserDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = getServiceSupabase();
  const [user, balance, profiles, readings, actions, bonusTx, referralUser, consents, ad] = await Promise.all([
    supabase.from("users").select("*").eq("id", id).single(),
    supabase.from("star_balances").select("balance").eq("user_id", id).single(),
    supabase.from("user_profiles").select("*").eq("user_id", id),
    supabase.from("readings")
      .select("id, consultation_type, emotion_tag, stars_spent, created_at")
      .eq("user_id", id)
      .order("created_at", { ascending: false }),
    supabase.from("admin_actions")
      .select("action, payload, created_at")
      .eq("target_type", "user").eq("target_id", id)
      .in("action", ["star_adjust", "fortune_grant"])
      .order("created_at", { ascending: false }).limit(50),
    supabase.from("star_transactions")
      .select("source, amount")
      .eq("user_id", id)
      .in("source", ["welcome_bonus", "first_charge_bonus", "referral_invitee"]),
    // 초대한 사람 몫은 횟수 제한이 없어 행을 받으면 Max rows 에 잘린다 — 서버 함수가 건수·별·초대한 사람을 센다(전 기간, 제외 없음)
    supabase.rpc("admin_referral_user", { p_user_id: id }),
    supabase.from("user_consents")
      .select("item, action, version, screen, platform, created_at")
      .eq("user_id", id),
    supabase.from("ad_consents")
      .select("status, first_granted_at, granted_at, withdrawn_at")
      .eq("user_id", id)
      .maybeSingle(),
  ]);
  if (!user.data) notFound();

  // 로그인 수단과 그 수단의 과거 탈퇴 횟수 (재가입 유저 판별) — account_withdrawals 는 탈퇴해도 남는 원장
  let identity: UserIdentity | null = null;
  let identityFailed = false;
  try {
    identity = primaryIdentity(await getUserIdentities(id));
  } catch {
    identityFailed = true;
  }
  let withdrawalCount = 0;
  if (identity) {
    const { count } = await supabase
      .from("account_withdrawals")
      .select("id", { count: "exact", head: true })
      .eq("kakao_id_hash", identityHash(identity.provider, identity.providerUserId));
    withdrawalCount = count ?? 0;
  }

  const bonusRows = bonusTx.data ?? [];
  const welcomeBonus = bonusRows.find((t) => t.source === "welcome_bonus");
  const firstChargeBonus = bonusRows.find((t) => t.source === "first_charge_bonus");
  const inviteeBonus = bonusRows.find((t) => t.source === "referral_invitee");
  // 함수는 한 행을 준다(BIGINT 는 문자열일 수 있다). 실패면 칸마다 '—' — 0·없음으로 위장하지 않는다.
  const ref = ((referralUser.data ?? []) as Record<string, unknown>[])[0];
  const invitedCount = Number(ref?.invited_count ?? 0) || 0;
  const starsEarned = Number(ref?.stars_earned ?? 0) || 0;
  const inviterId = (ref?.inviter_user_id as string | null | undefined) ?? null;
  const inviterName = (ref?.inviter_nickname as string | null | undefined) || "(이름 없음)";
  const inviteGranted = (ref?.invite_granted as boolean | null | undefined) ?? null;

  // 이 유저 대상 개별 팝업 이력 + 확인 여부
  const { data: userPopups } = await supabase
    .from("popups")
    .select("id, title, created_at")
    .eq("target_user_id", id)
    .order("created_at", { ascending: false })
    .limit(20);
  const popupIds = (userPopups ?? []).map((p) => p.id);
  const ackedAt = new Map<string, string>();
  if (popupIds.length) {
    const { data: acks } = await supabase
      .from("popup_acks")
      .select("popup_id, acknowledged_at")
      .eq("user_id", id)
      .in("popup_id", popupIds);
    for (const a of acks ?? []) ackedAt.set(a.popup_id, a.acknowledged_at);
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-xl font-bold">{user.data.nickname ?? id}</h1>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded bg-white/5 p-3">별 잔액: <b>{balance.data?.balance ?? 0}</b></div>
        <div className="rounded bg-white/5 p-3">리딩 수: <b>{(readings.data ?? []).length}</b></div>
        <div className="rounded bg-white/5 p-3">웰컴 별: <b>{welcomeBonus ? `지급 (${welcomeBonus.amount}별)` : "미지급"}</b></div>
        <div className="rounded bg-white/5 p-3">첫 충전 보너스: <b>{firstChargeBonus ? `지급 (${firstChargeBonus.amount}별)` : "미지급"}</b></div>
        <div className="rounded bg-white/5 p-3">초대 가입 선물: <b>{inviteeBonus ? `지급 (${inviteeBonus.amount}별)` : "없음"}</b></div>
        <div className="rounded bg-white/5 p-3">친구 초대 선물: <b>{referralUser.error ? "—" : invitedCount ? `${invitedCount}건 · ${starsEarned}별` : "없음"}</b></div>
        <div className="rounded bg-white/5 p-3">
          나를 초대한 사람:{" "}
          {referralUser.error ? (
            <b>—</b>
          ) : inviteGranted === null ? (
            <b>없음</b>
          ) : (
            <b>
              {inviterId ? (
                <Link href={`/admin/users/${inviterId}`} className="underline">{inviterName}</Link>
              ) : (
                "(탈퇴)"
              )}
              {` · ${inviteGranted ? "지급" : "대기"}`}
            </b>
          )}
        </div>
        <div className="rounded bg-white/5 p-3">과거 탈퇴: <b>{identityFailed ? "—" : `${withdrawalCount}회`}</b>{withdrawalCount > 0 ? " · 재가입 유저" : ""}</div>
        <div className="rounded bg-white/5 p-3">로그인: <b>{identityFailed ? "—" : identity?.provider === "apple" ? "애플" : identity ? "카카오" : "없음"}</b></div>
      </div>
      <div>
        <div className="text-sm text-white/60 mb-2">
          동의{" "}
          <span className="text-white/40">
            · {new Date(user.data.created_at) < CONSENT_EFFECTIVE_AT ? "기존 회원(시행 전 가입)" : "신규 회원(시행 뒤 가입)"}
          </span>
        </div>
        {consents.error || ad.error ? (
          <LoadFailed block={consents.error ? "user_consents" : "ad_consents"} />
        ) : (
          <ul className="text-sm space-y-1">
            {(() => {
              const latest = latestByItem((consents.data ?? []) as ConsentRecord[]);
              return REQUIRED_ITEMS.map((item) => {
                const rec = latest.get(item);
                const st = itemStatus(rec, item);
                return (
                  <li key={item} className="rounded bg-white/5 px-3 py-2 flex justify-between gap-2">
                    <span>{ITEM_LABEL[item]}</span>
                    <span className={st.kind === "granted" ? "" : "text-white/50"}>
                      {st.label}
                      {rec && ` · ${kst(rec.created_at)} · ${screenLabel(rec.screen)} · ${rec.platform}`}
                    </span>
                  </li>
                );
              });
            })()}
            <li className="rounded bg-white/5 px-3 py-2 flex justify-between gap-2">
              <span>광고 수신</span>
              <span className={ad.data?.status === "granted" ? "" : "text-white/50"}>
                {!ad.data
                  ? "아직 안 함"
                  : ad.data.status === "granted"
                    ? `동의 · 처음 ${kst(ad.data.first_granted_at)} · 최근 ${kst(ad.data.granted_at)}`
                    : `철회 · ${ad.data.withdrawn_at ? kst(ad.data.withdrawn_at) : "—"}`}
              </span>
            </li>
          </ul>
        )}
      </div>
      <div>
        <div className="text-sm text-white/60 mb-2">생일 프로필 ({(profiles.data ?? []).length})</div>
        <ul className="text-sm space-y-1">
          {(profiles.data ?? []).map((p) => (
            <li key={p.id} className="rounded bg-white/5 px-3 py-2">
              {p.display_name} — {p.birth_date} {p.is_primary ? "★" : ""}
            </li>
          ))}
        </ul>
      </div>
      <div>
        <div className="text-sm text-white/60 mb-2">리딩 목록 ({(readings.data ?? []).length})</div>
        {(readings.data ?? []).length === 0 ? (
          <p className="text-sm text-white/40">리딩 없음</p>
        ) : (
          <ul className="text-sm space-y-1">
            {(readings.data ?? []).map((r) => (
              <li key={r.id}>
                <Link
                  href={`/admin/readings/${r.id}`}
                  className="rounded bg-white/5 px-3 py-2 flex justify-between gap-2 hover:bg-white/10 transition"
                >
                  <span className="min-w-0 truncate">
                    <span className="text-white/40 mr-2">{r.consultation_type}</span>
                    {readingTitle(r.emotion_tag, r.consultation_type)}
                  </span>
                  <span className="text-white/40 shrink-0">
                    {r.stars_spent === 0 ? "무료" : `⭐${r.stars_spent}`} ·{" "}
                    {new Date(r.created_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <div className="text-sm text-white/60 mb-2">조정 이력</div>
        {(actions.data ?? []).length === 0 ? (
          <p className="text-sm text-white/40">이력 없음</p>
        ) : (
          <ul className="text-sm space-y-1">
            {(actions.data ?? []).map((a, i) => {
              const p = (a.payload ?? {}) as Record<string, unknown>;
              const date = new Date(a.created_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });
              const desc = a.action === "star_adjust"
                ? `별 ${p.delta} 조정 · ${p.reason ?? ""}`
                : `무료 ${p.fortuneKind} ${p.bonus}회 부여 · ${p.reason ?? ""}`;
              return (
                <li key={i} className="rounded bg-white/5 px-3 py-2 flex justify-between gap-2">
                  <span>{desc}</span>
                  <span className="text-white/40 shrink-0">{date}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <UserActions userId={id} />
      <div>
        <div className="text-sm text-white/60 mb-2">
          보낸 팝업 ({(userPopups ?? []).length})
        </div>
        {(userPopups ?? []).length === 0 ? (
          <p className="text-sm text-white/40 mb-2">없음</p>
        ) : (
          <ul className="text-sm space-y-1 mb-3">
            {(userPopups ?? []).map((p) => {
              const acked = ackedAt.get(p.id);
              return (
                <li key={p.id} className="rounded bg-white/5 px-3 py-2 flex justify-between gap-2">
                  <span>{p.title}</span>
                  <span className="text-white/40 shrink-0">
                    {acked
                      ? `확인 ${new Date(acked).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}`
                      : "미확인"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <PopupSend userId={id} />
      </div>
    </div>
  );
}
