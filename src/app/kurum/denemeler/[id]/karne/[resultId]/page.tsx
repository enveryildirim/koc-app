import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/modules/identity/server";
import { examReport, findPeriodExam, resultSolutionTokens } from "@/modules/exams/server";
import { publicOrigin } from "@/shared/origin";
import Karne from "@/modules/exams/ui/Karne";
import PeriodExamKarne from "@/modules/exams/ui/PeriodExamKarne";
import { PageHeader } from "@/shared/ui/kurum";
import PrintButton from "@/shared/ui/PrintButton";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string; resultId: string }> }) {
  const ownerId = await requireOwner();
  const { id, resultId } = await params;
  const report = await examReport(ownerId, id);
  if (!report) {
    const exam = await findPeriodExam(ownerId, id, resultId);
    const student = exam?.participants[0];
    if (!exam || !student || !student.grades || !student.questionCount) notFound();
    return (
      <>
        <PageHeader title="Öğrenci karnesi" back={{ href: `/kurum/denemeler/${id}?student=${encodeURIComponent(resultId)}#sonuc`, label: exam.name }}
          actions={<PrintButton label="Karneyi yazdır" />} />
        <PeriodExamKarne exam={exam} student={student} />
      </>
    );
  }
  const row = report.rows.find((r) => r.id === resultId);
  if (!row) notFound();
  // Havuzdan kurulmuş denemede kişisel çözüm QR'ı (yalnızca yanlış ve boşlar; öğretmen yayınlayınca açılır)
  const fromBank = report.secs.some((s) => s.items?.length);
  const token = fromBank ? (await resultSolutionTokens(ownerId, id)).get(resultId) : null;
  const solutionUrl = token ? `${await publicOrigin()}/cozum/${token}` : null;
  return (
    <>
      <PageHeader
        title="Öğrenci karnesi"
        back={{ href: `/kurum/denemeler/${id}`, label: report.exam.name }}
        actions={
          <>
            {report.secs.some((s) => s.items?.length) && (
              <Link href={`/kurum/denemeler/${id}/benzer?${new URLSearchParams({ result: resultId })}`} className="btn-secondary" title="Bu öğrencinin yanlış ya da boş bıraktığı sorular ile havuzdaki benzer, aynı kazanım ve aynı konu soruları">
                Yanlışlardan tekrar
              </Link>
            )}
            <PrintButton label="Karneyi yazdır" />
          </>
        }
      />
      <Karne report={report} row={row} solutionUrl={solutionUrl} />
    </>
  );
}
