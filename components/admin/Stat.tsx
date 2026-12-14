// components/admin/Stat.tsx — 어드민 KPI 카드(Stat) + 어제 대비 증감(Delta).
// 왜 공유하나: 대시보드(app/admin/page.tsx)와 트래픽(app/admin/traffic/page.tsx)이 같은 표현을
// 써야 한다. 화면마다 복제하면 증감 색·소수점·"(어제 N)" 표기가 조용히 갈려서 두 화면 숫자를
// 나란히 놓고 못 읽게 된다.
import type { ReactNode } from "react";
import type { Split } from "@/lib/admin/platform";

export function Delta({ today, yesterday, label = "어제" }: { today: number; yesterday: number; label?: string }) {
  if (yesterday === 0) return <span className="text-lg font-normal text-white/40">{label} 0</span>;
  const pct = ((today - yesterday) / yesterday) * 100;
  const cls = pct > 0 ? "text-emerald-400" : pct < 0 ? "text-red-400" : "text-white/40";
  // 바깥은 줄바꿈 허용 — 누적값이 커지면(예: "(어제까지 107,900)") 통짜 nowrap 이 375px 를 넘겨
  // 대시보드 전체에 가로 스크롤을 만든다. 조각별로만 nowrap 을 걸어 "%"와 "(…)" 사이에서 끊는다.
  return (
    <span className="text-lg font-normal">
      <span className={`${cls} whitespace-nowrap`}>{pct > 0 ? "+" : ""}{pct.toFixed(1)}%</span>{" "}
      <span className="text-white/40 whitespace-nowrap">({label} {yesterday.toLocaleString()})</span>
    </span>
  );
}

/** 카드 맨 아래 "웹 n · 앱 n" — 대시보드 웹/앱 나눠 보기(admin_dashboard_platform). 앱이 0 보다 크면 앱 쪽을 밝게.
 *  s.os 가 있으면(대시보드 '오늘' 칸) 앱을 "iOS n · 안드 n" 으로 나누고, OS 칸이 생기기 전 앱 기록이 남으면
 *  "OS 모름 n" 을 덧붙인다(0 이면 안 쓴다). 조각마다 nowrap — 좁은 폭에선 조각 사이에서 줄이 바뀐다. */
export function SplitLine({ s }: { s: Split }) {
  const part = (label: string, v: number, app: boolean) => (
    <span className={`whitespace-nowrap${app && v > 0 ? " text-sky-300" : ""}`}>{label} {v.toLocaleString()}</span>
  );
  if (!s.os) {
    return (
      <span className="whitespace-nowrap">
        웹 {s.web.toLocaleString()} · <span className={s.app > 0 ? "text-sky-300" : undefined}>앱 {s.app.toLocaleString()}</span>
      </span>
    );
  }
  const unknown = Math.max(0, s.app - s.os.ios - s.os.android);
  return (
    <span>
      {part("웹", s.web, false)} · {part("iOS", s.os.ios, true)} · {part("안드", s.os.android, true)}
      {unknown > 0 && <> · {part("OS 모름", unknown, true)}</>}
    </span>
  );
}

// sub: 값 아래 한 줄. children(=Delta)은 값과 같은 줄이라 서브라인 자리가 없다.
// split: 그 아래 "웹 · 앱" 한 줄(없으면 안 그린다 — 조회 실패 때 0 으로 위장하지 않는다).
export function Stat({ label, value, children, sub, split }: { label: string; value: string | number; children?: ReactNode; sub?: ReactNode; split?: Split | null }) {
  return (
    <div className="rounded-xl bg-white/5 border border-white/10 p-4">
      <div className="text-[12px] text-white/60">{label}</div>
      <div className="text-2xl font-bold mt-1 flex items-baseline gap-x-2 flex-wrap">
        <span>{value}</span>
        {children}
      </div>
      {sub && <div className="text-[12px] text-white/50 mt-1.5">{sub}</div>}
      {split && <div className="text-[12px] text-white/50 mt-1"><SplitLine s={split} /></div>}
    </div>
  );
}
