import LegalHistoryList from "@/components/legal/LegalHistoryList";
import { legalVersionsNewestFirst } from "@/lib/legal/archive";

export default function PrivacyHistoryPage() {
  return (
    <LegalHistoryList
      title="지난 개인정보처리방침"
      basePath="/privacy"
      dates={legalVersionsNewestFirst("privacy").map((v) => v.effective)}
    />
  );
}
