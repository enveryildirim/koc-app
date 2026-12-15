import Link from "next/link";
import { fmtDate, fmtNet } from "../domain";
import { periodWrongAndBlank } from "../period-exam";
import type { PeriodExam } from "../server";

export default function PeriodExamKarne({ exam, student }: { exam: PeriodExam; student: PeriodExam["participants"][number] }) {
  const grades = student.grades ?? [];
  const subjects = new Map(exam.subjects.map((subject) => [subject.id, subject]));
  const missed = student.answers ? periodWrongAndBlank(student.assigned, student.answers) : [];
  const bookletHref = `/kurum/denemeler/${encodeURIComponent(exam.id)}/kitapcik?${new URLSearchParams({ student: student.studentId, include: "booklet" })}`;
  return (
    <article className="karne mx-auto max-w-[210mm] bg-surface p-4 text-sm shadow-sm ring-1 ring-rule sm:p-8 print:p-6 print:shadow-none print:ring-0">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b-4 border-brand-600 pb-3">
        <div>
          <div className="text-xs font-semibold text-brand-600">Dönem denemesi karnesi</div>
          <h2 className="text-xl font-bold">{exam.name}</h2>
          <div className="text-xs text-lead">{fmtDate(exam.date)} · {exam.academicYear}–{exam.academicYear + 1} · {exam.term}. kayıt dönemi</div>
        </div>
        <div className="text-sm">
          <div className="font-semibold">{student.studentName}</div>
          <div className="text-xs text-lead">Öğrenci no {student.studentNo}</div>
        </div>
      </header>
      <div className="mt-4 overflow-x-auto print:overflow-visible">
        <table className="w-full border-collapse text-xs">
          <thead className="bg-paper"><tr>
            <th scope="col" className="px-2 py-2 text-left">Ders</th>
            {["Soru", "Doğru", "Yanlış", "Boş", "Puan / 100"].map((label) => <th scope="col" className="px-2 py-2 text-right" key={label}>{label}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-rule">
            {student.assigned.map((section, index) => {
              const subject = section.subjectId ? subjects.get(section.subjectId) : undefined;
              const grade = grades[index];
              const label = `${subject?.code ? `${subject.code} · ` : ""}${section.name}`;
              const historyHref = section.subjectId
                ? `/kurum/ogrenciler/${encodeURIComponent(student.studentId)}?${new URLSearchParams({ subject: section.subjectId, exam: exam.id })}#donem-dersi-${encodeURIComponent(section.subjectId)}`
                : undefined;
              return <tr key={section.subjectId ?? index}>
                <th scope="row" className="px-2 py-1.5 text-left font-medium">
                  {historyHref ? <>
                    <Link href={historyHref} prefetch={false} className="no-print text-brand-700 underline underline-offset-2"
                      aria-label={`${label} ders geçmişini aç`}>{label}</Link>
                    <span className="hidden print:inline">{label}</span>
                  </> : label}
                </th>
                <td className="px-2 py-1.5 text-right tabular-nums">{section.count}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{grade?.d ?? "—"}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{grade?.y ?? "—"}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{grade?.b ?? "—"}</td>
                <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{!grade ? "Sonuç bekleniyor" : grade.score === null ? "İptal" : fmtNet(grade.score)}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      {student.answers && <section className="mt-5 break-inside-avoid-page">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">Yanlış ve boş sorular</h3>
          <Link href={bookletHref} prefetch={false} className="no-print text-xs text-brand-700 underline underline-offset-2">Öğrencinin kitapçığını aç</Link>
        </div>
        {missed.length === 0 ? <p className="mt-1 text-xs text-lead">Yanlış veya boş soru yok.</p> : (
          <div className="mt-2 overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-paper"><tr>
                <th scope="col" className="px-2 py-1.5 text-right">Soru</th>
                <th scope="col" className="px-2 py-1.5 text-left">Ders</th>
                <th scope="col" className="px-2 py-1.5 text-left">Konu / kazanım</th>
                <th scope="col" className="px-2 py-1.5 text-center">Cevabı</th>
                <th scope="col" className="px-2 py-1.5 text-center">Doğru</th>
              </tr></thead>
              <tbody className="divide-y divide-rule">
                {missed.map((row) => <tr key={row.number}>
                  <td className="px-2 py-1 text-right tabular-nums">{row.number}</td>
                  <td className="px-2 py-1">{row.course}</td>
                  <td className="px-2 py-1 text-lead">{row.topic || "—"}</td>
                  <td className="px-2 py-1 text-center">{row.status === "blank" ? "Boş" : row.answer === "*" ? "Çift işaret" : row.answer}</td>
                  <td className="px-2 py-1 text-center font-semibold">{row.expected}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        )}
      </section>}
      <p className="mt-3 text-xs text-lead">Ders puanı geçerli sorular üzerinden hesaplanır. İptal edilen sorular doğru, yanlış ve boş sayılarına katılmaz.</p>
    </article>
  );
}
