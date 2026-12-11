import { notFound } from "next/navigation";
import TermsBody from "@/components/legal/TermsBody";
import LegalHistoryView from "@/components/legal/LegalHistoryView";
import { findLegalVersion } from "@/lib/legal/archive";

export default async function TermsVersionPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  const version = findLegalVersion("terms", date);
  if (!version) notFound();
  const Body = version.body === "live" ? TermsBody : version.body;
  return (
    <LegalHistoryView title="이용약관" date={date} isLive={version.body === "live"} currentHref="/terms">
      <Body />
    </LegalHistoryView>
  );
}
