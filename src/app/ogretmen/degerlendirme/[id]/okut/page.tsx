import { notFound } from "next/navigation";
import { requireStaff } from "@/modules/identity/server";
import { assessmentSheet } from "@/modules/assessment/server";
import AssessmentScanScreen from "@/modules/assessment/ui/AssessmentScanScreen";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [staff, { id }] = await Promise.all([requireStaff(), params]);
  const sheet = await assessmentSheet(staff.ownerId, id, { teacherId: staff.role === "TEACHER" ? staff.teacherId : undefined });
  if (!sheet) notFound();
  return <AssessmentScanScreen sheet={sheet} base={`/ogretmen/degerlendirme/${id}`} />;
}
