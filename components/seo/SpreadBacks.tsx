import Icon from "@/components/common/Icon";

/** 배열 카드 뒷면을 장수만큼 겹친 그림 — 타로 고르기(SpreadPicker)·방 배열 목록(묶음 9 ⑤ T1)과 같은 밤 뒷면 */
export default function SpreadBacks({ count, size = "sm" }: { count: number; size?: "sm" | "md" }) {
  const md = size === "md";
  // 일곱 장도 칸에 들어가게 많을수록 더 겹친다
  const overlap = md ? (count > 5 ? -25 : count > 3 ? -22 : -16) : count > 5 ? -16 : -13;
  return (
    <span className={`flex shrink-0 items-center justify-center ${md ? "w-[92px] h-[60px]" : "w-[58px]"}`} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={`flex shrink-0 items-center justify-center rounded-sm border border-gold bg-night ring-1 ring-white ${md ? "h-[48px] w-[32px]" : "h-[33px] w-[22px]"}`}
          style={{ transform: `rotate(${(i - (count - 1) / 2) * 6}deg)`, marginLeft: i ? overlap : 0 }}
        >
          <Icon name="sparkle" size={md ? 12 : 9} className="text-gold" />
        </span>
      ))}
    </span>
  );
}
