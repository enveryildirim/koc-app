import { notFound } from "next/navigation";
import { requireOwner } from "@/modules/identity/server";
import { assessmentSheet } from "@/modules/assessment/server";
import AssessmentScanScreen from "@/modules/assessment/ui/AssessmentScanScreen";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [ownerId, { id }] = await Promise.all([requireOwner(), params]);
  const sheet = await assessmentSheet(ownerId, id);
  if (!sheet) notFound();
  return <AssessmentScanScreen sheet={sheet} base={`/kurum/degerlendirme/${id}`} />;
}
