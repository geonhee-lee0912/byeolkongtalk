/** 가이드 첫머리 — 손님 질문을 머리글로, 별콩이 답을 첫 문단으로. 검색으로 온 손님에게 "이 글이 어떤 고민에 답하는지"를 먼저 보여 준다.
 *  질문 머리글(운영자 12-06 B안): 채팅 말풍선·상자 없이 본문 글꼴로, 아래 얇은 줄로 본문과 나눈다 */
export default function GuideOpener({
  ask,
  children,
  label = "이런 고민이라면",
  className = "mt-5",
}: {
  ask: string;
  children: React.ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <div className={`${className} pb-6 border-b border-lilac-mid/50`}>
      <p className="text-12 font-bold text-accent">{label}</p>
      <p className="mt-1.5 text-16 font-bold text-eye-purple leading-snug break-keep">“{ask}”</p>
      <div className="mt-2.5 text-15 text-eye-purple/90 leading-relaxed space-y-3 break-keep">{children}</div>
    </div>
  );
}
