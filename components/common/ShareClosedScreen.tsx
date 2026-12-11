import Link from "next/link";

// 남이 연 상담 결과(타로·사주) — 공유가 끝났다는 안내 + 별콩톡 시작. 비로그인이면 로그인 길(lib/consult-share-closed)
export default function ShareClosedScreen({ loginHref }: { loginHref: string | null }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-5 text-center">
      <p className="text-14 text-text-light mb-4">공유가 끝난 결과야</p>
      <Link href="/" className="btn btn-primary btn-md">
        별콩톡 시작하기
      </Link>
      {loginHref && (
        <Link href={loginHref} className="btn btn-text btn-md mt-2 text-13 text-text-light">
          내 결과라면 로그인해서 볼 수 있어
        </Link>
      )}
    </main>
  );
}
