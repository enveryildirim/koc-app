import { PageHeader, Empty } from "@/shared/ui/kurum";
import { assessmentScanPages } from "../internal/scan-pages";
import type { assessmentSheet } from "../internal/assessments";
import AssessmentScan from "./AssessmentScan";

export default function AssessmentScanScreen({ sheet, base }: {
  sheet: NonNullable<Awaited<ReturnType<typeof assessmentSheet>>>;
  base: string;
}) {
  const { assessment, course } = sheet;
  const pages = assessmentScanPages(sheet);
  return <>
    <PageHeader title="Formu okut" sub={`${assessment.title} · ${course.classroom}`} back={{ href: base, label: "Değerlendirme" }} />
    {pages.length ? <AssessmentScan assessmentId={assessment.id} criteria={assessment.criteria} pages={pages}
      formHref={`${base}/form?okut=1`} resultHref={base} /> : <Empty>Bu sınıfta okutulacak öğrenci satırı yok.</Empty>}
  </>;
}
