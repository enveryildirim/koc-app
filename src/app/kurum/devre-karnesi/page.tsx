import Link from "next/link";
import { activeAcademicYear, classroomsOf, listAcademicTerms } from "@/modules/enrollment/server";
import { hasCapability, requireOwner } from "@/modules/identity/server";
import { termReport } from "@/modules/reporting/server";
import TermNoteEditor from "@/modules/reporting/ui/term-report/TermNoteEditor";
import TermReportCard from "@/modules/reporting/ui/term-report/TermReportCard";
import { Empty, PageHeader, Tabs } from "@/shared/ui/kurum";
import PrintButton from "@/shared/ui/PrintButton";
import { ymd } from "@/shared/date";

export const dynamic = "force-dynamic";

type SP = Promise<{ class?: string; term?: string; student?: string; view?: string }>;

/**
 * Devre karnesi: grubun seçili devredeki devam, şifâhî, tahriri ve ezber özeti; adab ve hoca görüşü burada yazılır.
 * "Yazdır" görünümünde her öğrencinin karnesi ayrı A4 sayfasıdır.
 */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  if (!await hasCapability(ownerId, "levelPromotion")) {
    return <Empty>Devre karnesi bu birimde kapalı. <Link href="/kurum" className="underline">Özete dön</Link></Empty>;
  }
  const sp = await searchParams;
  const today = ymd();
  const [year, classrooms] = await Promise.all([activeAcademicYear(ownerId), classroomsOf(ownerId)]);
  const header = <PageHeader title="Devre karnesi" sub="Devam, şifâhî, tahriri ve ezber kayıtlardan gelir; adab ve hoca görüşünü buradan yazın." />;
  const terms = year ? await listAcademicTerms(ownerId, year.id) : [];
  if (!terms.length) {
    return <>{header}<Empty>Önce eğitim yılının devrelerini girin. <Link href="/kurum/egitim-yillari" className="underline">Eğitim yılları</Link></Empty></>;
  }
  if (!classrooms.length) {
    return <>{header}<Empty>Önce bir grup oluşturun. <Link href="/kurum/siniflar" className="underline">Gruplar</Link></Empty></>;
  }
  // Varsayılan devre: bugünün devresi, yoksa başlamış son devre, o da yoksa ilk devre
  const term = terms.find((t) => t.id === sp.term)
    ?? terms.find((t) => t.startsOn <= today && today <= t.endsOn)
    ?? [...terms].reverse().find((t) => t.startsOn <= today)
    ?? terms[0];
  const classroom = classrooms.find((c) => c.id === sp.class) ?? classrooms[0];
  const report = await termReport(ownerId, classroom.id, term.id, today);
  const base = `/kurum/devre-karnesi?class=${classroom.id}&term=${term.id}`;

  if (sp.view === "yazdir") {
    const students = sp.student ? report.students.filter((s) => s.id === sp.student) : report.students;
    return (
      <>
        <PageHeader
          title={sp.student ? "Devre karnesi önizleme" : `Devre karneleri · ${students.length} öğrenci`}
          sub={`${report.classroom.name} · ${report.term.name}. Yazdırırken her karne ayrı sayfaya basılır.`}
          back={{ href: base, label: "Devre karnesi" }}
          actions={<PrintButton label="Yazdır" duplex={students.length > 1} />}
        />
        {students.length === 0 ? <Empty>Bu grupta öğrenci yok.</Empty> : (
          <div className="space-y-6 print:space-y-0">
            {students.map((s) => (
              <div key={s.id} data-print-unit className="print:break-after-page print:last:break-after-auto">
                <TermReportCard report={report} student={s} />
              </div>
            ))}
          </div>
        )}
      </>
    );
  }

  return (
    <div>
      <PageHeader
        title="Devre karnesi"
        sub="Devam, şifâhî, tahriri ve ezber kayıtlardan gelir; adab ve hoca görüşünü buradan yazın."
        actions={report.students.length > 0 && <Link href={`${base}&view=yazdir`} className="btn-primary">Karneleri yazdır</Link>}
      />
      <Tabs tabs={classrooms.map((c) => ({ key: c.id, href: `/kurum/devre-karnesi?class=${c.id}&term=${term.id}`, label: c.name }))} active={classroom.id} />
      <nav aria-label="Devreler" className="mb-4 flex flex-wrap gap-1.5">
        {terms.map((t) => (
          <Link
            key={t.id}
            href={`/kurum/devre-karnesi?class=${classroom.id}&term=${t.id}`}
            aria-current={t.id === term.id ? "page" : undefined}
            className={`rounded-md px-3 py-1 text-sm ring-1 ring-rule ${t.id === term.id ? "bg-graphite font-semibold text-surface" : "text-lead hover:text-graphite"}`}
          >
            {t.name}
          </Link>
        ))}
      </nav>
      {report.students.length === 0 ? <Empty>Bu grupta öğrenci yok.</Empty> : (
        <TermNoteEditor
          key={`${classroom.id}:${term.id}`}
          termId={term.id}
          previewBase={`${base}&view=yazdir&student=`}
          rows={report.students.map((s) => ({
            id: s.id,
            name: s.name,
            studentNo: s.studentNo,
            attendance: s.attendance.rate,
            oral: s.oral.average,
            written: s.written.average,
            memorization: s.memorization.total ? `${s.memorization.done}/${s.memorization.total}` : "—",
            debts: s.memorization.debts,
            conduct: s.conduct,
            comment: s.comment,
          }))}
        />
      )}
    </div>
  );
}
