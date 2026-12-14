// 1:1 문의 새 글 주소의 미리 채움(?category=&title=&body=)을 읽는다. 계약은 inquiries-prefill.test.ts.
import { isInquiryCategory, INQUIRY_TITLE_MAX, type InquiryCategory } from "./inquiries";

const PREFILL_BODY_MAX = 1000;

export function parseSupportPrefill(params: URLSearchParams): { category: InquiryCategory; title: string; body: string } {
  const c = params.get("category");
  return {
    category: isInquiryCategory(c) ? c : "usage",
    title: (params.get("title") ?? "").slice(0, INQUIRY_TITLE_MAX),
    body: (params.get("body") ?? "").slice(0, PREFILL_BODY_MAX),
  };
}
