"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BirthdaySelect from "@/components/byeoljari/BirthdaySelect";
import ConstellationPreview from "@/components/byeoljari/ConstellationPreview";
import ButtonDots from "@/components/common/ButtonDots";
import Icon from "@/components/common/Icon";

// 만들기 → memberId 저장(뷰어 식별) → 개인 별자리로 이동. 진입 시 claim 트리거 유지.
export default function ByeoljariCreatePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [birth, setBirth] = useState("");
  const [namePublic, setNamePublic] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    setLoggedIn(!!localStorage.getItem("byeolkong_user"));
    let cancelled = false;
    (async () => {
      // claim(익명 맵을 로그인 계정으로 이관) 먼저 → 그래야 owner_user_id 로 내 맵이 잡힌다.
      await fetch("/api/fortune/byeoljari/claim", { method: "POST" }).catch(() => {});
      const res = await fetch("/api/fortune/byeoljari").then((r) => r.json()).catch(() => null);
      if (cancelled) return;
      if (res?.map?.shareId) {
        if (res.map.memberId) {
          localStorage.setItem(`byeoljari:me:${res.map.shareId}`, res.map.memberId);
        }
        router.replace(`/fortune/byeoljari/${res.map.shareId}`);
        return; // redirect 중이므로 checking 유지(폼 안 보임)
      }
      setChecking(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/fortune/byeoljari", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName: name, birthDate: birth, namePublic }),
      });
      const data = await res.json();
      if (data.ok && data.shareId) {
        if (data.memberId) localStorage.setItem(`byeoljari:me:${data.shareId}`, data.memberId);
        router.push(`/fortune/byeoljari/${data.shareId}`);
      } else if (data.reason === "under_14") {
        setError("만 14세 이상만 참여할 수 있어");
      } else {
        setError("잘 안 됐어. 잠시 후 다시 시도해 줘.");
      }
    } catch {
      setError("잘 안 됐어. 잠시 후 다시 시도해 줘.");
    } finally {
      setBusy(false);
    }
  }

  if (checking) {
    return (
      <main className="mx-auto w-full max-w-md px-4 py-16 text-center text-text-light">
        <Icon name="sparkle" size={22} className="mx-auto text-gold animate-pulse-soft" />
        <p className="mt-3 text-14">별자리를 불러오는 중…</p>
      </main>
    );
  }

  return (
    // w-full — body flex-col 안에서 mx-auto 가 stretch 를 무효화해 내용물 폭으로 줄어드는 것 방지([shareId] 지도 폭 출렁임과 동일 결함)
    // 디자인 다듬기 인연 별자리 ①②③ M1(운영자 11-21): 머리 '인연 별자리'와 겹치던 큰 제목 '인연 별자리 만들기'를 빼고,
    // 칸 이름(참여 폼 ⑨와 같게)·안내 반말, 로그인 안내 + '로그인하고 시작하기'를 비로그인에게만 한 줄로
    <main className="mx-auto w-full max-w-md px-4 py-8">
      <div className="mb-5 space-y-1.5 text-center text-14 text-text-light">
        <p>생일을 넣으면 네 별이 가운데 떠</p>
        <p>친구를 부르면 궁합 관계를 별자리로 볼 수 있어</p>
        <p>관계 속에 유난히 잘 맞는 특별한 인연도 찾아줄게</p>
      </div>
      <ConstellationPreview />
      <p className="mt-4 mb-5 text-center text-12 text-text-light">친구를 부를수록 이렇게 자라나</p>
      <div className="flex flex-col gap-4">
        <div>
          <p className="mb-1.5 text-13 font-bold text-eye-purple">이름</p>
          <input
            className="w-full rounded-lg border border-lilac bg-white px-3 py-2"
            placeholder="이름을 알려줄래?"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <p className="mb-1.5 text-13 font-bold text-eye-purple">생일</p>
          <BirthdaySelect value={birth} onChange={setBirth} />
        </div>
        <label className="flex items-center gap-2 text-14 text-text-light">
          <input
            type="checkbox"
            checked={namePublic}
            onChange={(e) => setNamePublic(e.target.checked)}
            className="h-4 w-4 accent-lilac-deep"
          />
          별자리에 내 이름 보이기
        </label>
        {error && <p className="text-12 text-red-500 text-center">{error}</p>}
        <button
          disabled={busy || !name || !birth}
          onClick={create}
          className="btn btn-primary btn-lg"
        >
          {busy ? <ButtonDots /> : "만들기"}
        </button>
      </div>
      <p className="mt-3 text-11 text-text-light text-center leading-relaxed">
        만 14세 이상만 이용할 수 있어. 생년월일은 별자리 계산에만 쓰이고 다른
        사람에게 보이지 않아. 입력한 정보를 어떻게 처리하는지는{" "}
        <Link href="/privacy" className="underline">
          개인정보처리방침
        </Link>
        에서 볼 수 있어.
      </p>
      {!loggedIn && (
        <p className="mt-4 text-center text-12 text-text-light">
          로그인하면 이 별자리를 계속 볼 수 있어 ·{" "}
          <a href="/login?next=/fortune/byeoljari" className="font-bold text-accent">
            로그인하고 시작하기
          </a>
        </p>
      )}
    </main>
  );
}
