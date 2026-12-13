"use client";

// 사주톡 사람 고르기 — '그 사람이랑 나' 칸은 상대를, 혼자 보는 고민은 누구 사주로 볼지(includeSelf, 내 사주가 맨 위·기본)를 고른다.
// 상대 고르기는 지워진 components/saju/ProfilePicker.tsx(98cf55f2^)를 바탕으로 줄였다.
// 저장된 사람 고르기 · 새로 넣기(POST /api/profiles 로 먼저 저장 — 시작 라우트는 프로필 id 만 받는다) ·
// "그 사람 생일은 몰라 — 내 사주로만 볼게". 내 칸과 따로 둔다(옛 사주 상담에서 내 칸에 상대 생일을 넣어 엉뚱한 사주로 풀린 일이 있었다).
import { useEffect, useState } from "react";
import SajuIdentityRow, { sajuCaption } from "@/components/saju/SajuIdentityRow";
import ProfileForm, { type ProfilePayload } from "@/components/saju/ProfileForm";
import { profileSaveErrorMessage } from "@/components/saju/profile-save-error";
import type { SajuResult } from "@/lib/saju/calc";

interface PickerProfile {
  id: string;
  displayName: string;
  relationType: string;
  isPrimary: boolean;
  birthDate: string | null;
  birthTime: string | null;
  saju: SajuResult | null;
}

/** 고르는 동그라미 — 상대 줄마다 붙여 '하나 고르는 칸'으로 읽히게(운영자 12-13) */
function RadioDot({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`w-5 h-5 shrink-0 rounded-full border-2 flex items-center justify-center transition-colors ${
        on ? "border-accent" : "border-lilac-mid"
      }`}
    >
      {on && <span className="w-2.5 h-2.5 rounded-full bg-accent" />}
    </span>
  );
}

const RELATION_LABEL: Record<string, string> = { family: "가족", friend: "친구", partner: "연인", other: "기타" };

/** undefined = 아직 안 골랐다 · null = 그 사람 생일 몰라(내 사주로만) · 문자열 = 저장된 프로필 id */
export type PartnerChoice = string | null | undefined;

export default function PartnerPicker({
  selfId,
  value,
  onChange,
  disabled,
  includeSelf = false,
}: {
  /** 내 프로필 — 상대 고르기에선 목록에서 뺀다(같은 사람을 두 칸에 넣지 못하게) */
  selfId: string | null;
  /** 혼자 보는 고민 — 내 사주를 맨 위에 넣고('내 사주'), '생일 몰라'는 없다(운영자 12-13) */
  includeSelf?: boolean;
  value: PartnerChoice;
  onChange: (v: PartnerChoice) => void;
  disabled?: boolean;
}) {
  const [profiles, setProfiles] = useState<PickerProfile[]>([]);
  const [ready, setReady] = useState(false);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(): Promise<PickerProfile[]> {
    const d = await fetch("/api/profiles", { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : null))
      .catch(() => null);
    const all = (d?.profiles ?? []) as PickerProfile[];
    const list = includeSelf
      ? [...all.filter((p) => p.isPrimary), ...all.filter((p) => !p.isPrimary)]
      : all.filter((p) => !p.isPrimary && p.id !== selfId);
    setProfiles(list);
    return list;
  }

  useEffect(() => {
    void (async () => {
      const list = await load();
      if (list.length === 0) setAdding(true);
      setReady(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selfId]);

  async function handleNew(payload: ProfilePayload) {
    if (payload.birthDate === null) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(profileSaveErrorMessage(res.status, body.error));
        return;
      }
      const d = (await res.json()) as { profile: PickerProfile };
      await load();
      setAdding(false);
      onChange(d.profile.id);
    } catch {
      setError("연결이 잠시 흔들렸어. 다시 시도해줄래?");
    } finally {
      setSaving(false);
    }
  }

  if (!ready) return <p className="text-center text-13 text-text-light py-4">잠시만…</p>;

  const unknownOn = value === null;

  return (
    <div role="radiogroup" aria-label={includeSelf ? "누구 사주로 볼까" : "같이 볼 사람"} className="flex flex-col gap-2">
      {!adding &&
        profiles.map((p) => {
          const usable = !!p.saju && !!p.birthDate;
          const on = value === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled || !usable}
              onClick={() => onChange(p.id)}
              className={`card p-3 flex items-center gap-3 text-left transition disabled:opacity-60 ${
                on ? "outline-2 outline-accent -outline-offset-2" : ""
              }`}
            >
              {p.saju ? (
                <SajuIdentityRow
                  saju={p.saju}
                  title={p.isPrimary ? "내 사주" : p.displayName}
                  badge={p.isPrimary ? null : (RELATION_LABEL[p.relationType] ?? "지인")}
                  caption={sajuCaption(p.saju, p)}
                />
              ) : (
                <div className="flex-1 min-w-0">
                  <div className="text-14 font-bold text-eye-purple truncate">{p.displayName}</div>
                  <div className="text-11 text-text-light mt-0.5">생일 미입력</div>
                </div>
              )}
              <RadioDot on={on} />
            </button>
          );
        })}

      {/* '생일 몰라'는 저장된 사람 바로 아래 — 새로 넣기보다 먼저 보이게. 생김새는 사람 줄과 같고,
          한자 자리엔 '모른다'는 물음표 칸(사주판 시주 '모름' 칸과 같은 점선) — 운영자 12-13.
          저장된 사람이 없어 넣기 칸이 열려 있어도 늘 보인다. 혼자 보는 고민엔 없다 */}
      {!includeSelf && (
        <button
          type="button"
          role="radio"
          aria-checked={unknownOn}
          disabled={disabled}
          onClick={() => onChange(null)}
          className={`card p-3 flex items-center gap-3 text-left transition disabled:opacity-60 ${
            unknownOn ? "outline-2 outline-accent -outline-offset-2" : ""
          }`}
        >
          <div
            aria-hidden
            className="shrink-0 w-11 h-11 rounded-xl border border-dashed border-lilac-mid bg-lilac-soft/30 flex items-center justify-center text-text-light"
          >
            <span className="text-20 font-bold leading-none">?</span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-14 font-bold text-eye-purple truncate">그 사람 생일은 몰라</div>
            <div className="text-11 text-text-light mt-0.5 truncate">내 사주로만 볼게</div>
          </div>
          <RadioDot on={unknownOn} />
        </button>
      )}

      {adding ? (
        <div className="card p-3">
          <ProfileForm mode="acquaintance" submitLabel="이 사람으로 하기" loading={saving} onSubmit={handleNew} />
          {error && <p className="text-12 text-red-500 text-center mt-2">{error}</p>}
          {profiles.length > 0 && (
            <button type="button" onClick={() => setAdding(false)} className="mx-auto mt-3 block text-12 text-text-light underline">
              저장된 사람에서 고르기
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setAdding(true)}
          className="rounded-2xl p-3 border border-dashed border-lilac-mid text-13 text-accent font-bold"
        >
          + 새로 넣기
        </button>
      )}
    </div>
  );
}
