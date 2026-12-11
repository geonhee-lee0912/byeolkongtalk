import { notFound } from "next/navigation";
import PrivacyBody from "@/components/legal/PrivacyBody";
import LegalHistoryView from "@/components/legal/LegalHistoryView";
import { findLegalVersion } from "@/lib/legal/archive";

export default async function PrivacyVersionPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  const version = findLegalVersion("privacy", date);
  if (!version) notFound();
  const Body = version.body === "live" ? PrivacyBody : version.body;
  return (
    <LegalHistoryView title="개인정보처리방침" date={date} isLive={version.body === "live"} currentHref="/privacy">
      <Body />
    </LegalHistoryView>
  );
}
