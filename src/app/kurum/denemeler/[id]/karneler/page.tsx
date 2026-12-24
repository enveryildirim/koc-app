import { notFound } from "next/navigation";
import { requireOwner } from "@/modules/identity/server";
import { examReport, findPeriodExam, resultSolutionTokens } from "@/modules/exams/server";
import { publicOrigin } from "@/shared/origin";
import Karne from "@/modules/exams/ui/Karne";
import PeriodExamKarne from "@/modules/exams/ui/PeriodExamKarne";
import { Empty, PageHeader } from "@/shared/ui/kurum";
import PrintButton from "@/shared/ui/PrintButton";

export const dynamic = "force-dynamic";

/** Seçili sınıfın (veya tüm kurumun) karneleri; her karne yazdırırken ayrı sayfaya düşer. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ class?: string }> }) {
  const ownerId = await requireOwner();
  const { id } = await params;
  const { class: classId } = await searchParams;
  const report = await examReport(ownerId, id);
  if (!report) {
    const exam = await findPeriodExam(ownerId, id);
    if (!exam) notFound();
    const students = exam.participants.filter((student) => student.grades && student.questionCount > 0);
    return (
      <>
        <PageHeader title={`Toplu karne · ${students.length} öğrenci`} sub={`${exam.name} · Sonucu kaydedilen öğrenciler`}
          back={{ href: `/kurum/denemeler/${id}?tab=analysis`, label: "Deneme analizi" }}
          actions={students.length > 0 && <PrintButton label="Öğrenci karnelerini yazdır" duplex={students.length > 1} />} />
        {students.length ? <div className="space-y-6 print:space-y-0">
          {students.map((student) => <div key={student.studentId} data-print-unit className="print:break-after-page print:last:break-after-auto">
            <PeriodExamKarne exam={exam} student={student} />
          </div>)}
        </div> : <Empty>Bu denemede henüz kaydedilmiş bir sonuç yok.</Empty>}
      </>
    );
  }
  const rows = report.rows
    .filter((r) => !classId || r.classId === classId)
    .sort((a, b) => a.className.localeCompare(b.className, "tr") || a.studentNo.localeCompare(b.studentNo));
  // Havuzdan kurulmuş denemede her karneye kişisel çözüm QR'ı
  const tokens = report.secs.some((s) => s.items?.length) ? await resultSolutionTokens(ownerId, id) : null;
  const origin = await publicOrigin();
  return (
    <>
      <PageHeader
        title={`Toplu karne · ${rows.length} öğrenci`}
        sub="Yazdırırken her karne ayrı sayfaya basılır."
        back={{ href: `/kurum/denemeler/${id}${classId ? `?class=${classId}` : ""}`, label: report.exam.name }}
        actions={<PrintButton label="Tümünü yazdır" duplex={rows.length > 1} />}
      />
      <div className="space-y-6 print:space-y-0">
        {rows.map((r) => (
          <div key={r.id} data-print-unit className="print:break-after-page print:last:break-after-auto">
            <Karne report={report} row={r} solutionUrl={tokens?.get(r.id) ? `${origin}/cozum/${tokens.get(r.id)}` : null} />
          </div>
        ))}
      </div>
    </>
  );
}
