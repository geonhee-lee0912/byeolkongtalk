// components/admin/ContributionHero.tsx — 1층 히어로. "지금 장사가 되고 있나" 한 줄.
//
// 스펙 §8: 손익 한 줄은 차트가 아니라 **히어로 숫자**다. 값 하나를 크게 보여주는 게
// 스파크라인보다 정확하다 — 추세는 바로 아래 밴드가 답한다.
import { formatSignedWon } from "@/lib/admin/format";
import { STATUS } from "@/lib/admin/colors";

// 창 = 오늘 하루(KST 자정부터 지금까지 — 운영자 12-27, 전엔 최근 7일 합). 덜 끝난 날이라 이른 시간엔 0원 근처다.
export function ContributionHero({
  revenueWon,
  adSpendWon,
  apiCostWon,
  costRecorded,
  adMissing,
}: {
  revenueWon: number;
  adSpendWon: number;
  apiCostWon: number;
  /** 오늘 llm_usage 줄이 있는가. 없으면 원가 0원이 아니라 '아직 기록 없음'이다. */
  costRecorded: boolean;
  /**
   * 🔴 오늘 광고비 줄이 아직 없다(`ad_spend` 행 0개 — 0원 입력과 구별된다). 매시 정각 동기화 전이거나
   * 광고를 안 돌린 날이다. 광고를 돌렸는데 이걸 말하지 않으면 **기여가 그만큼 과대**로 조용히 읽힌다.
   */
  adMissing: boolean;
}) {
  // 🔴 원가 기록이 없으면 기여에서 **빼지 않는다**(0 으로 위장하지 않는다 — 스펙 §3). 빠졌다는 사실은 캡션이 말한다.
  const contribution = costRecorded
    ? revenueWon - adSpendWon - apiCostWon
    : revenueWon - adSpendWon;
  const negative = contribution < 0;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
      <div className="text-[12px] text-white/60">
        기여 <span className="text-white/35">(오늘 · KST 자정부터 지금까지)</span>
      </div>
      {/* 🔴 STATUS 를 Tailwind arbitrary-value 클래스에 보간하지 않는다(정적 스캔 불가 — Metric.tsx
          참조). 색만 style 로 바인딩한다. */}
      <div className="text-4xl font-bold mt-1" style={{ color: negative ? STATUS.serious : STATUS.good }}>
        {formatSignedWon(contribution)}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-[13px]">
        <span className="text-white/70">
          매출 <span className="text-white">{formatSignedWon(revenueWon)}</span>
        </span>
        <span className="text-white/70">
          광고비 <span className="text-white">{formatSignedWon(-adSpendWon)}</span>
        </span>
        <span className="text-white/70">
          API 원가{" "}
          <span className="text-white">
            {costRecorded ? formatSignedWon(-apiCostWon) : "—"}
          </span>
        </span>
      </div>
      {!costRecorded && (
        <div className="text-[11px] text-white/40 mt-2 leading-snug">
          오늘 API 원가 기록이 아직 없다 — <b className="text-white/60">기여에서 빠져 있다</b>. 위 값은 매출 − 광고비다.
        </div>
      )}
      {/* 🔴 광고비 줄 없음 — 이게 없으면 기여가 조용히 과대로 읽힌다. */}
      {adMissing && (
        <div className="text-[11px] mt-2 leading-snug" style={{ color: STATUS.warning }}>
          오늘 광고비 기록이 아직 없다 — 광고를 돌렸다면 그만큼 <b>기여가 과대</b>로 보인다. 매시 정각에 메타에서 가져온다.
        </div>
      )}
      <div className="text-[11px] text-white/35 mt-1.5 leading-snug">
        인프라 비용(Vercel·Supabase)은 빠져 있다 — 월 단위로만 파악된다.
      </div>
    </div>
  );
}
