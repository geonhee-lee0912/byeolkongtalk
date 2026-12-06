import Link from "next/link";
import { FortuneIcon } from "@/components/fortune/FortuneIcon";
import { FORTUNE_CONFIG, type FortuneType } from "@/lib/fortune/types";

/** 글 중간 상품 한 칸 — 주 버튼은 글 끝 '이어서 묻기' 하나라 여긴 보조 버튼 */
export default function InlineProduct({ type, lead }: { type: FortuneType; lead: string }) {
  const c = FORTUNE_CONFIG[type];
  return (
    <div className="card-inner mt-5 flex items-center gap-3">
      <FortuneIcon type={type} size={48} className="shrink-0 object-contain" />
      <div className="min-w-0 flex-1">
        <p className="text-12 text-text-light">{lead}</p>
        <p className="text-14 font-bold text-eye-purple break-keep">{c.label}</p>
      </div>
      <Link href={c.href} className="btn btn-secondary btn-sm shrink-0">
        보러 가기
      </Link>
    </div>
  );
}
