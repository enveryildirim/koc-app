import Link from "next/link";
import { activeAcademicYear, classroomsOf, listAcademicTerms } from "@/modules/enrollment/server";
import { fmtNet } from "@/modules/exams";
import { hasCapability, isAccountOwner, requireOwner } from "@/modules/identity/server";
import { termReport } from "@/modules/reporting/server";
import CommentCollector from "@/modules/reporting/ui/term-report/CommentCollector";
import EvaluationMatrix from "@/modules/reporting/ui/term-report/EvaluationMatrix";
import ReportCardStudio from "@/modules/reporting/ui/term-report/ReportCardStudio";
import TermReportCard from "@/modules/reporting/ui/term-report/TermReportCard";
import { Empty, PageHeader, Tabs } from "@/shared/ui/kurum";
import PrintButton from "@/shared/ui/PrintButton";
import { ymd } from "@/shared/date";
import { experienceFor } from "../_turler/sunucu";

export const dynamic = "force-dynamic";

type SP = Promise<{ class?: string; term?: string; student?: string; view?: string; tab?: string }>;

/**
 * Dönem / devre karnesi:
 * - Değerlendirme sekmesi: davranış/adab formu kriterleri, hızlı matris ve ek bilgi alanları
 * - Görüşler sekmesi: etüt mesulü, yönetici, ders öğretmeni ve özel kaynak görüşleri
 * - Karne ve Tasarım sekmesi: Seçenek 1 (logo, kalıp, renk, başlık, imza, görünür bloklar) ve canlı A4 önizleme
 * - Yazdır görünümü (?view=yazdir): her öğrencinin karnesi ayrı A4 sayfasında
 */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  if (!await hasCapability(ownerId, "parentReports")) {
    return <Empty>Dönem karnesi bu birimde kapalı. <Link href="/kurum" className="underline">Özete dön</Link></Empty>;
  }
  const sp = await searchParams;
  const today = ymd();
  const [year, classrooms, experience, canManage] = await Promise.all([
    activeAcademicYear(ownerId),
    classroomsOf(ownerId),
    experienceFor(ownerId),
    isAccountOwner(),
  ]);
  const termWord = experience.labels.term;
  const pageTitle = `${termWord} karnesi`;
  const defaultCardTitle = `${termWord} Karnesi`;
  const pageSub = "Değerlendirme formunu doldurun, sorumlu görüşlerini toplayın, karnede nelerin görüneceğini seçip yazdırın.";
  const header = <PageHeader title={pageTitle} sub={pageSub} />;

  const terms = year ? await listAcademicTerms(ownerId, year.id) : [];
  if (!terms.length) {
    return (
      <>
        {header}
        <Empty>
          Önce eğitim yılının {termWord.toLocaleLowerCase("tr")} tarihlerini girin.{" "}
          <Link href="/kurum/egitim-yillari" className="underline">Eğitim yılları</Link>
        </Empty>
      </>
    );
  }
  if (!classrooms.length) {
    return (
      <>
        {header}
        <Empty>
          Önce bir {experience.labels.classroom.toLocaleLowerCase("tr")} oluşturun.{" "}
          <Link href="/kurum/siniflar" className="underline">{experience.labels.classroom}lar</Link>
        </Empty>
      </>
    );
  }

  // Varsayılan dönem: bugünün dönemi, yoksa başlamış son dönem, o da yoksa ilk dönem
  const term = terms.find((t) => t.id === sp.term)
    ?? terms.find((t) => t.startsOn <= today && today <= t.endsOn)
    ?? [...terms].reverse().find((t) => t.startsOn <= today)
    ?? terms[0];
  const classroom = classrooms.find((c) => c.id === sp.class) ?? classrooms[0];
  const report = await termReport(ownerId, classroom.id, term.id, today);
  const base = `/kurum/devre-karnesi?class=${classroom.id}&term=${term.id}`;
  const tab = sp.tab === "gorusler" ? "gorusler" : sp.tab === "tasarim" ? "tasarim" : "degerlendirme";

  if (sp.view === "yazdir") {
    const students = sp.student ? report.students.filter((s) => s.id === sp.student) : report.students;
    return (
      <>
        <PageHeader
          title={sp.student ? `${pageTitle} önizleme` : `${pageTitle} · ${students.length} öğrenci`}
          sub={`${report.classroom.name} · ${report.term.name}. Yazdırırken her karne ayrı sayfadan başlar.`}
          back={{ href: `${base}&tab=${tab}`, label: pageTitle }}
          actions={<PrintButton label="Yazdır" duplex={students.length > 1} />}
        />
        {students.length === 0 ? <Empty>Bu {experience.labels.classroom.toLocaleLowerCase("tr")}ta öğrenci yok.</Empty> : (
          <div className="space-y-6 print:space-y-0">
            {students.map((s) => (
              <div key={s.id} data-print-unit="flow" className="print:break-after-page print:last:break-after-auto">
                <TermReportCard report={report} student={s} defaultTitle={defaultCardTitle} />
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
        title={pageTitle}
        sub={pageSub}
        actions={report.students.length > 0 && (
          <Link href={`${base}&tab=${tab}&view=yazdir`} className="btn-primary">Karneleri yazdır</Link>
        )}
      />

      {/* Sınıf / Grup seçimi */}
      <Tabs
        tabs={classrooms.map((c) => ({ key: c.id, href: `/kurum/devre-karnesi?class=${c.id}&term=${term.id}&tab=${tab}`, label: c.name }))}
        active={classroom.id}
      />

      {/* Dönem seçimi */}
      <nav aria-label={`${termWord}ler`} className="mb-3 flex flex-wrap gap-1.5">
        {terms.map((t) => (
          <Link
            key={t.id}
            href={`/kurum/devre-karnesi?class=${classroom.id}&term=${t.id}&tab=${tab}`}
            aria-current={t.id === term.id ? "page" : undefined}
            className={`rounded-md px-3 py-1 text-sm ring-1 ring-rule ${t.id === term.id ? "bg-graphite font-semibold text-surface" : "text-lead hover:text-graphite"}`}
          >
            {t.name}
          </Link>
        ))}
      </nav>

      {/* Çalışma sekmeleri */}
      <nav aria-label="Karne bölümleri" className="mb-4 flex flex-wrap gap-1 border-b border-rule pb-2">
        {[
          { key: "degerlendirme", label: "Değerlendirme" },
          { key: "gorusler", label: "Görüşler" },
          { key: "tasarim", label: "Karne ve tasarım" },
        ].map((it) => (
          <Link
            key={it.key}
            href={`${base}&tab=${it.key}`}
            aria-current={tab === it.key ? "page" : undefined}
            className="tab"
          >
            {it.label}
          </Link>
        ))}
      </nav>

      {report.students.length === 0 ? (
        <Empty>Bu {experience.labels.classroom.toLocaleLowerCase("tr")}ta öğrenci yok.</Empty>
      ) : tab === "degerlendirme" ? (
        <EvaluationMatrix
          key={`eval:${classroom.id}:${term.id}`}
          termId={term.id}
          classroomId={classroom.id}
          classroomName={classroom.name}
          form={report.form}
          classExtras={report.selection.classExtras[classroom.id] ?? {}}
          students={report.students.map((s) => ({
            id: s.id,
            name: s.name,
            studentNo: s.studentNo,
            conduct: s.conduct,
            ratings: s.ratings,
            studentExtras: s.studentExtras,
          }))}
          previewBase={`${base}&tab=${tab}&view=yazdir&student=`}
          canConfigure={canManage}
        />
      ) : tab === "gorusler" ? (
        <CommentCollector
          key={`comments:${classroom.id}:${term.id}`}
          termId={term.id}
          sources={report.available.commentSources}
          students={report.students.map((s) => {
            const metrics: { label: string; value: string }[] = [];
            if (report.capabilities.attendance && s.attendance.rate !== null) metrics.push({ label: "Devam", value: `%${s.attendance.rate}` });
            const lastExam = s.exams[s.exams.length - 1];
            if (report.capabilities.commonExams && lastExam) metrics.push({ label: "Son deneme", value: `${fmtNet(lastExam.net)} net` });
            if (report.capabilities.assessments && s.writtenSelectedAvg !== null) metrics.push({ label: "Yazılı/Uyg.", value: `${s.writtenSelectedAvg}` });
            if (report.capabilities.memorization && s.memorization.rate !== null) metrics.push({ label: "Ezber", value: `%${s.memorization.rate}` });
            return {
              id: s.id,
              name: s.name,
              studentNo: s.studentNo,
              metrics,
              comments: Object.fromEntries(s.comments.map((c) => [c.sourceKey, c.body])),
            };
          })}
          previewBase={`${base}&tab=${tab}&view=yazdir&student=`}
        />
      ) : (
        <ReportCardStudio
          key={`studio:${classroom.id}:${term.id}`}
          report={report}
          defaultTitle={defaultCardTitle}
          canEditDesign={canManage}
        />
      )}
    </div>
  );
}
