import { fmtDay } from "@/shared/date";
import { PageHeader, Empty } from "@/shared/ui/kurum";
import PrintButton from "@/shared/ui/PrintButton";
import { ASSESSMENT_TYPES } from "../index";
import { assessmentScanPages } from "../internal/scan-pages";
import type { assessmentSheet } from "../internal/assessments";
import AssessmentScanPrint from "./AssessmentScanPrint";

export default function AssessmentScanPrintScreen({ sheet, institution, backHref }: {
  sheet: NonNullable<Awaited<ReturnType<typeof assessmentSheet>>>;
  institution: string;
  backHref: string;
}) {
  const { assessment, course } = sheet;
  const pages = assessmentScanPages(sheet);
  const context = `${ASSESSMENT_TYPES[assessment.type]?.label} · ${course.name} · ${course.classroom} · ${fmtDay(assessment.date)}`;
  return <>
    <PageHeader title="Okutulabilir puan cetveli" back={{ href: backHref, label: assessment.title }} actions={pages.length > 0 && <PrintButton label="Yazdır" />} />
    {pages.length ? <AssessmentScanPrint title={assessment.title} institution={institution} context={context} pages={pages} criteria={assessment.criteria} />
      : <Empty>Bu sınıfta cetvele basılacak öğrenci yok.</Empty>}
  </>;
}
