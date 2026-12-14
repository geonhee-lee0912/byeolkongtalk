import LegalHistoryList from "@/components/legal/LegalHistoryList";
import { legalVersionsNewestFirst } from "@/lib/legal/archive";

export default function TermsHistoryPage() {
  return (
    <LegalHistoryList
      title="지난 약관"
      basePath="/terms"
      dates={legalVersionsNewestFirst("terms").map((v) => v.effective)}
    />
  );
}
