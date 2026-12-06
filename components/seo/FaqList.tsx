import Icon from "@/components/common/Icon";

/** 자주 묻는 질문 — 눌러서 펼친다. 답은 접혀 있어도 HTML 에 그대로 있어 검색엔진이 읽는다 */
export default function FaqList({ faq }: { faq: { q: string; a: string }[] }) {
  return (
    <div className="flex flex-col gap-2">
      {faq.map((f) => (
        <details key={f.q} className="card group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-13 font-bold text-eye-purple [&::-webkit-details-marker]:hidden">
            <span className="break-keep">Q. {f.q}</span>
            <Icon name="chev_d" size={16} className="shrink-0 text-text-light transition group-open:rotate-180" />
          </summary>
          <p className="mt-2 text-13 text-eye-purple leading-relaxed break-keep">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
