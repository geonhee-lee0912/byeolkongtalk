import Image from "next/image";

/** 가이드 첫머리 대화 — 손님 말풍선(오른쪽) → 별콩이 답(왼쪽). 검색으로 온 손님에게 "여기서는 이렇게 물어보면 된다"를 먼저 보여 준다 */
export default function GuideOpener({ ask, children }: { ask: string; children: React.ReactNode }) {
  return (
    <div className="mt-5 flex flex-col gap-2.5">
      <p className="self-end max-w-[85%] bg-eye-purple text-white text-14 leading-snug px-3.5 py-2.5 rounded-2xl rounded-br-sm break-keep">
        {ask}
      </p>
      <div className="flex items-start gap-2">
        <Image src="/byeolkong-head.png" alt="" width={34} height={34} className="shrink-0 rounded-full bg-lilac-soft" aria-hidden />
        <div className="max-w-[85%] bg-white shadow-card text-14 text-eye-purple/90 leading-relaxed px-3.5 py-2.5 rounded-2xl rounded-tl-sm space-y-2 break-keep">
          <p className="text-11 font-bold text-accent">별콩이</p>
          {children}
        </div>
      </div>
    </div>
  );
}
