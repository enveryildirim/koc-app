import Link from "next/link";
import { SCHOOL_PASS_SCORE, formatSchoolScore, termScore, yearScore } from "@/modules/enrollment";
import { activeAcademicYear, classroomsOf, listAcademicTerms, schoolGradeSheet } from "@/modules/enrollment/server";
import SchoolGradeGrid from "@/modules/enrollment/ui/school-records/SchoolGradeGrid";
import { hasCapability, requireOwner } from "@/modules/identity/server";
import { Empty, PageHeader, Tabs } from "@/shared/ui/kurum";
import { ymd } from "@/shared/date";

export const dynamic = "force-dynamic";

type SP = Promise<{ class?: string; term?: string; subject?: string }>;

/**
 * Okul notları: grubun dönemlik okul not çizelgesi. Özet görünümünde öğrenci × okul dersi dönem puanı ve zayıf sayısı;
 * ders seçilince 2 yazılı + 2 performans notu elle girilir. Excel'den toplu aktarım ayrı sayfada.
 */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  if (!await hasCapability(ownerId, "schoolRecords")) {
    return <Empty>Okul kayıtları bu birimde kapalı. <Link href="/kurum" className="underline">Özete dön</Link></Empty>;
  }
  const sp = await searchParams;
  const today = ymd();
  const sub = "Okulda alınan yazılı ve performans notları; dönem puanı girilen notların ortalamasıdır.";
  const [year, classrooms] = await Promise.all([activeAcademicYear(ownerId), classroomsOf(ownerId)]);
  const terms = year ? await listAcademicTerms(ownerId, year.id) : [];
  if (!terms.length) {
    return <><PageHeader title="Okul notları" sub={sub} /><Empty>Önce eğitim yılının dönemlerini girin. <Link href="/kurum/egitim-yillari" className="underline">Eğitim yılları</Link></Empty></>;
  }
  if (!classrooms.length) {
    return <><PageHeader title="Okul notları" sub={sub} /><Empty>Önce bir sınıf oluşturun. <Link href="/kurum/siniflar" className="underline">Sınıflar</Link></Empty></>;
  }
  const term = terms.find((t) => t.id === sp.term)
    ?? terms.find((t) => t.startsOn <= today && today <= t.endsOn)
    ?? [...terms].reverse().find((t) => t.startsOn <= today)
    ?? terms[0];
  const classroom = classrooms.find((c) => c.id === sp.class) ?? classrooms[0];
  const sheet = await schoolGradeSheet(ownerId, classroom.id, term.id);
  const subject = sheet.subjects.find((s) => s.id === sp.subject);
  const base = `/kurum/okul-notlari?class=${classroom.id}&term=${term.id}`;
  const pill = (active: boolean) =>
    `rounded-md px-3 py-1 text-sm ring-1 ring-rule ${active ? "bg-graphite font-semibold text-surface" : "text-lead hover:text-graphite"}`;

  return (
    <div>
      <PageHeader
        title="Okul notları"
        sub={sub}
        actions={sheet.subjects.length > 0 && <Link href={`/kurum/okul-notlari/aktar?class=${classroom.id}&term=${term.id}`} className="btn-secondary">Excel’den aktar</Link>}
      />
      <Tabs tabs={classrooms.map((c) => ({ key: c.id, href: `/kurum/okul-notlari?class=${c.id}&term=${term.id}`, label: c.name }))} active={classroom.id} />
      <nav aria-label="Dönemler" className="mb-3 flex flex-wrap gap-1.5">
        {terms.map((t) => (
          <Link key={t.id} href={`/kurum/okul-notlari?class=${classroom.id}&term=${t.id}${subject ? `&subject=${subject.id}` : ""}`} aria-current={t.id === term.id ? "page" : undefined} className={pill(t.id === term.id)}>
            {t.name}
          </Link>
        ))}
      </nav>
      {sheet.subjects.length === 0 ? (
        <Empty>
          {classroom.name} sınıfında okul dersi yok. Derslerde türü “Okul” olan ve kataloğa bağlı dersler burada listelenir.{" "}
          <Link href="/kurum/dersler" className="underline">Dersler</Link>
        </Empty>
      ) : sheet.students.length === 0 ? <Empty>Bu sınıfta öğrenci yok.</Empty> : (
        <>
          <nav aria-label="Dersler" className="mb-4 flex flex-wrap gap-1.5">
            <Link href={base} aria-current={!subject ? "page" : undefined} className={pill(!subject)}>Özet</Link>
            {sheet.subjects.map((s) => (
              <Link key={s.id} href={`${base}&subject=${s.id}`} aria-current={subject?.id === s.id ? "page" : undefined} className={pill(subject?.id === s.id)}>{s.name}</Link>
            ))}
          </nav>
          {subject ? (
            <SchoolGradeGrid
              key={`${classroom.id}:${term.id}:${subject.id}`}
              termId={term.id}
              subjectId={subject.id}
              subjectName={subject.name}
              rows={sheet.students.map((s) => ({ id: s.id, name: s.name, studentNo: s.studentNo, grades: s.grades[subject.id] }))}
            />
          ) : (
            <div className="card overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-rule text-left text-xs text-lead">
                    <th className="px-3 py-2 font-medium">Öğrenci</th>
                    {sheet.subjects.map((s) => (
                      <th key={s.id} className="px-2 py-2 text-right font-medium">
                        <Link href={`${base}&subject=${s.id}`} className="hover:text-graphite">{s.code || s.name}</Link>
                      </th>
                    ))}
                    <th className="px-2 py-2 text-right font-medium">Ortalama</th>
                    <th className="px-3 py-2 text-right font-medium">Zayıf</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule/70">
                  {sheet.students.map((st) => {
                    const scores = sheet.subjects.map((s) => termScore(st.grades[s.id]));
                    const weak = scores.filter((v) => v !== null && v < SCHOOL_PASS_SCORE).length;
                    return (
                      <tr key={st.id}>
                        <td className="px-3 py-1.5">{st.name}<span className="block text-xs text-lead">{st.studentNo}</span></td>
                        {scores.map((v, i) => (
                          <td key={sheet.subjects[i].id} className={`px-2 py-1.5 text-right tabular-nums ${v !== null && v < SCHOOL_PASS_SCORE ? "font-semibold text-red-700" : ""}`}>
                            {formatSchoolScore(v)}
                          </td>
                        ))}
                        <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{formatSchoolScore(yearScore(scores))}</td>
                        <td className={`px-3 py-1.5 text-right tabular-nums ${weak ? "font-semibold text-red-700" : "text-lead"}`}>{weak || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="border-t border-rule px-3 py-2 text-xs text-lead">
                Dönem puanı {SCHOOL_PASS_SCORE}’nin altındaki dersler kırmızıdır. Ortalama, notu girilmiş derslerin dönem puanlarının ortalamasıdır.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
