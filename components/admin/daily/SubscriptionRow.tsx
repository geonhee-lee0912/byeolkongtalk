// components/admin/daily/SubscriptionRow.tsx — 별마루 구독 신규·만료(오늘/7일) + 현재 활성.
import { Stat } from "@/components/admin/Stat";
import type { Split } from "@/lib/admin/platform";

interface Sub { started: number; expired: number; activeNow: number }

type SubSplits = { startedToday: Split; expiredToday: Split; started7: Split; expired7: Split; active: Split };

export function SubscriptionRow({ today, last7, splits }: { today: Sub; last7: Sub; splits?: SubSplits | null }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      <Stat label="구독 신규 (오늘)" value={today.started} split={splits?.startedToday} />
      <Stat label="구독 만료 (오늘)" value={today.expired} split={splits?.expiredToday} />
      <Stat label="구독 신규 (7일)" value={last7.started} split={splits?.started7} />
      <Stat label="구독 만료 (7일)" value={last7.expired} split={splits?.expired7} />
      <Stat label="구독 중 (현재)" value={last7.activeNow} split={splits?.active} />
    </div>
  );
}
