import type { ReactNode } from "react";

// 밤하늘 판 — 타로 카드 판(CardSpreadView)에서 뺀 껍데기. 타로·사주 대화와 결과가 같이 쓴다(사주톡 타로 흐름 12-13).
// header 가 있으면 위에 얇은 줄(접는 고민 줄 등)을 두고 별은 몸에만, 없으면 판 전체에 별.
export default function NightPanel({ header, children }: { header?: ReactNode; children: ReactNode }) {
  if (header) {
    return (
      <div className="rounded-2xl bg-night overflow-hidden border border-lilac-mid/20">
        <div className="border-b border-white/10">{header}</div>
        <div className="relative p-5">
          <BackgroundStars />
          <div className="relative z-10">{children}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="relative rounded-2xl bg-night p-5 overflow-hidden border border-lilac-mid/20">
      <BackgroundStars />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

const STAR_POSITIONS = [
  { top: "10%", left: "8%", size: 3, delay: 0 },
  { top: "18%", left: "88%", size: 2, delay: 0.6 },
  { top: "32%", left: "18%", size: 2, delay: 1.2 },
  { top: "28%", left: "72%", size: 3, delay: 0.3 },
  { top: "48%", left: "4%", size: 2, delay: 1.8 },
  { top: "52%", left: "94%", size: 2, delay: 0.9 },
  { top: "66%", left: "12%", size: 3, delay: 2.1 },
  { top: "72%", left: "82%", size: 2, delay: 0.4 },
  { top: "86%", left: "32%", size: 2, delay: 1.5 },
  { top: "82%", left: "60%", size: 3, delay: 0.7 },
  { top: "14%", left: "48%", size: 2, delay: 2.3 },
  { top: "92%", left: "8%", size: 2, delay: 1.0 },
];

export function BackgroundStars() {
  return (
    <div className="absolute inset-0 pointer-events-none">
      {STAR_POSITIONS.map((s, i) => (
        <span
          key={i}
          className="absolute rounded-full bg-white"
          style={{
            top: s.top,
            left: s.left,
            width: `${s.size}px`,
            height: `${s.size}px`,
            boxShadow: `0 0 ${s.size * 2}px rgba(255,255,255,0.6)`,
            animationDelay: `${s.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
