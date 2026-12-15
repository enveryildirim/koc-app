import Link from "next/link";
import { activeAcademicYear, classroomsOf, listAcademicTerms, schoolGradeSheet, studentSchoolRecords } from "@/modules/enrollment/server";
import SchoolAbsenceGrid from "@/modules/enrollment/ui/school-records/SchoolAbsenceGrid";
import { hasCapability, isAccountOwner, requireOwner } from "@/modules/identity/server";
import { absenceLimits } from "@/modules/reporting/server";
import AbsenceLimitsForm from "@/modules/reporting/ui/school-records/AbsenceLimitsForm";
import { Empty, PageHeader, Tabs } from "@/shared/ui/kurum";
import { ymd } from "@/shared/date";

export const dynamic = "force-dynamic";

type SP = Promise<{ class?: string; term?: string }>;

/**
 * Okul devamsızlığı: okulda tutulan özürlü ve özürsüz devamsızlık gün sayısı, dönem dönem. Yıllık toplam birimin
 * sınırına (varsayılan özürsüz 10, toplam 30 gün) göre "yaklaşıyor" ve "aştı" uyarısı verir.
 */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  if (!await hasCapability(ownerId, "schoolRecords")) {
    return <Empty>Okul kayıtları bu birimde kapalı. <Link href="/kurum" className="underline">Özete dön</Link></Empty>;
  }
  const sp = await searchParams;
  const today = ymd();
  const sub = "Okuldaki devamsızlık gün sayısı; yıllık toplam sınıra yaklaşınca uyarır.";
  const [year, classrooms, limits, owner] = await Promise.all([activeAcademicYear(ownerId), classroomsOf(ownerId), absenceLimits(ownerId), isAccountOwner()]);
  const terms = year ? await listAcademicTerms(ownerId, year.id) : [];
  if (!year || !terms.length) {
    return <><PageHeader title="Okul devamsızlığı" sub={sub} /><Empty>Önce eğitim yılının dönemlerini girin. <Link href="/kurum/egitim-yillari" className="underline">Eğitim yılları</Link></Empty></>;
  }
  if (!classrooms.length) {
    return <><PageHeader title="Okul devamsızlığı" sub={sub} /><Empty>Önce bir sınıf oluşturun. <Link href="/kurum/siniflar" className="underline">Sınıflar</Link></Empty></>;
  }
  const term = terms.find((t) => t.id === sp.term)
    ?? terms.find((t) => t.startsOn <= today && today <= t.endsOn)
    ?? [...terms].reverse().find((t) => t.startsOn <= today)
    ?? terms[0];
  const classroom = classrooms.find((c) => c.id === sp.class) ?? classrooms[0];
  const sheet = await schoolGradeSheet(ownerId, classroom.id, term.id);
  const records = await studentSchoolRecords(ownerId, sheet.students.map((s) => s.id), year.id);
  const others = (studentId: string) => {
    const list = records.absences.filter((a) => a.studentId === studentId && a.termId !== term.id);
    return { excused: list.reduce((n, a) => n + a.excused, 0), unexcused: list.reduce((n, a) => n + a.unexcused, 0) };
  };

  return (
    <div>
      <PageHeader
        title="Okul devamsızlığı"
        sub={sub}
        actions={<Link href={`/kurum/okul-notlari/aktar?kind=absences&class=${classroom.id}&term=${term.id}`} className="btn-secondary">Excel’den aktar</Link>}
      />
      <Tabs tabs={classrooms.map((c) => ({ key: c.id, href: `/kurum/okul-devamsizligi?class=${c.id}&term=${term.id}`, label: c.name }))} active={classroom.id} />
      <nav aria-label="Dönemler" className="mb-4 flex flex-wrap gap-1.5">
        {terms.map((t) => (
          <Link
            key={t.id}
            href={`/kurum/okul-devamsizligi?class=${classroom.id}&term=${t.id}`}
            aria-current={t.id === term.id ? "page" : undefined}
            className={`rounded-md px-3 py-1 text-sm ring-1 ring-rule ${t.id === term.id ? "bg-graphite font-semibold text-surface" : "text-lead hover:text-graphite"}`}
          >
            {t.name}
          </Link>
        ))}
      </nav>
      {sheet.students.length === 0 ? <Empty>Bu sınıfta öğrenci yok.</Empty> : (
        <SchoolAbsenceGrid
          key={`${classroom.id}:${term.id}`}
          termId={term.id}
          termName={term.name}
          limits={limits}
          rows={sheet.students.map((s) => ({
            id: s.id, name: s.name, studentNo: s.studentNo,
            term: s.absence ?? { excused: 0, unexcused: 0 },
            others: others(s.id),
          }))}
        />
      )}
      <section className="mt-6 space-y-2">
        <h2 className="text-sm font-semibold">Devamsızlık sınırı</h2>
        <p className="text-sm text-lead">
          Yıl boyunca en fazla {limits.unexcused} gün özürsüz, toplam {limits.total} gün; sınıra {limits.warnWithin} gün ve daha az kalınca uyarılır.
          Yönetmelik değişirse sınırı buradan güncelleyin.
        </p>
        {owner && <AbsenceLimitsForm initial={limits} />}
      </section>
    </div>
  );
}
