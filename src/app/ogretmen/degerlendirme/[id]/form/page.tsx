import { notFound } from "next/navigation";
import { institutionName, requireStaff } from "@/modules/identity/server";
import { assessmentSheet } from "@/modules/assessment/server";
import AssessmentScanPrintScreen from "@/modules/assessment/ui/AssessmentScanPrintScreen";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [staff, { id }] = await Promise.all([requireStaff(), params]);
  const [sheet, institution] = await Promise.all([
    assessmentSheet(staff.ownerId, id, { teacherId: staff.role === "TEACHER" ? staff.teacherId : undefined }),
    institutionName(staff.ownerId),
  ]);
  if (!sheet) notFound();
  return <AssessmentScanPrintScreen sheet={sheet} institution={institution} backHref={`/ogretmen/degerlendirme/${id}/okut`} />;
}
