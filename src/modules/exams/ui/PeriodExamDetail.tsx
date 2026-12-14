import Link from "next/link";
import OmrScanner from "@/shared/omr/OmrScanner";
import { scanNumber } from "@/shared/omr/session";
import { Empty, PageHeader, th, td } from "@/shared/ui/kurum";
import { choicesFor, fmtDate } from "../domain";
import { periodExamFormSpec } from "../form-code";
import { examKeys } from "../omr";
import type { findPeriodExam } from "../internal/period-exams";
import PeriodExamEntry from "./PeriodExamEntry";
import PeriodExamKey from "./PeriodExamKey";

type Exam = NonNullable<Awaited<ReturnType<typeof findPeriodExam>>>;

export default function PeriodExamDetail({ exam, studentId, manager, scan }: { exam: Exam; studentId?: string; manager: boolean; scan: boolean }) {
  const base = `/kurum/denemeler/${exam.id}`;
  const selected = exam.participants.find((p) => p.studentId === studentId);
  const hasBooklet = exam.sections.some((section) => section.items?.length);
  const ready = exam.participants.filter((p) => p.questionCount > 0).length;
  const results = exam.participants.filter((p) => p.answers !== null).length;
  const choices = choicesFor(exam.type);
  const studentNo = selected ? scanNumber(selected.studentNo) : "";
  const entryHref = selected ? `${base}?student=${selected.studentId}` : base;
  return (
    <div className="space-y-4">
      <PageHeader title={exam.name}
        sub={`${fmtDate(exam.date)} · ${exam.academicYear}–${exam.academicYear + 1}, ${exam.term}. kayıt dönemi · ${ready} ${hasBooklet ? "kitapçık" : "katılımcı"} · ${results} sonuç${hasBooklet ? "" : " · Arşiv aktarımı"}`}
        back={{ href: "/kurum/denemeler", label: "Denemeler" }}
        actions={hasBooklet && ready > 0 && <Link className="btn-primary" href={`${base}/kitapcik`}>Toplu baskı</Link>} />
      {selected && (
        <section id="sonuc" className="card space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{selected.studentName} · {selected.studentNo}</h2>
            <Link href={`/kurum/ogrenciler/${selected.studentId}#donem-denemeleri`} className="btn-secondary">Öğrenci geçmişi</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th className={th}>Ders</th><th className={th}>Soru</th><th className={th}>Doğru</th><th className={th}>Yanlış</th><th className={th}>Boş</th><th className={th}>Puan</th></tr></thead>
              <tbody className="divide-y divide-rule">
                {exam.subjects.map((subject) => {
                  const index = selected.assigned.findIndex((s) => s.subjectId === subject.id);
                  const grade = selected.grades?.[index];
                  const status = !selected.subjectIds.includes(subject.id) ? "Öğrencinin döneminde yok" : index < 0 ? "Soru seti eksik" : "Sonuç bekleniyor";
                  return <tr key={subject.id}>
                    <td className={td}>{subject.code} · {subject.name}</td>
                    <td className={td}>{selected.assigned[index]?.count ?? "—"}</td>
                    <td className={td}>{grade?.d ?? "—"}</td><td className={td}>{grade?.y ?? "—"}</td><td className={td}>{grade?.b ?? "—"}</td>
                    <td className={td}>{grade ? grade.score ?? "İptal" : status}</td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
          {selected.questionCount > 0 && (
            <>
              {hasBooklet && !!studentNo && <nav className="flex flex-wrap gap-2" aria-label="Sonuç giriş yöntemi">
                <Link className={scan ? "btn-secondary" : "btn-primary"} href={`${entryHref}#sonuc`}>Elle gir</Link>
                <Link className={scan ? "btn-primary" : "btn-secondary"} href={`${entryHref}&tab=scan#sonuc`}>Bu öğrencinin formunu okut</Link>
              </nav>}
              {hasBooklet && scan && studentNo ? (
                <OmrScanner key={`optik:${selected.studentId}:${selected.version}`} spec={periodExamFormSpec(exam, selected, exam.formVersion)} keys={examKeys(selected.assigned, ["A"])} wrongPer={exam.wrongPer}
                  students={{ [studentNo]: selected.studentName }} existing={selected.version ? { [studentNo]: selected.version } : {}}
                  saveUrl={`/api/org/exams/personalized/${exam.id}/answers/${selected.studentId}`} resultsHref={`${entryHref}#sonuc`} />
              ) : <PeriodExamEntry key={`${selected.studentId}:${selected.version}`} examId={exam.id} studentId={selected.studentId}
                sections={selected.assigned.map(({ name, count }) => ({ name, count }))} answers={selected.answers} version={selected.version} choices={choices} />}
            </>
          )}
        </section>
      )}
      {!exam.participants.length ? <Empty>Bu denemede katılımcı kaydı kalmadı.</Empty> :
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className={th}>Öğrenci</th><th className={th}>Soru</th><th className={th}>Durum</th>{hasBooklet && <th className={th}>Baskı</th>}</tr></thead>
            <tbody className="divide-y divide-rule">
              {exam.participants.map((p) => <tr key={p.studentId}>
                <td className={td}><Link className="font-medium text-brand-600 hover:underline" href={`${base}?student=${p.studentId}#sonuc`}>{p.studentName} · {p.studentNo}</Link></td>
                <td className={td}>{p.questionCount || "—"}</td>
                <td className={td}>{p.answers !== null ? "Puanlandı" : p.questionCount ? "Sonuç bekleniyor" : "Kitapçık oluşmadı"}</td>
                {hasBooklet && <td className={td}>{p.questionCount > 0 && <Link className="text-brand-600 hover:underline" href={`${base}/kitapcik?student=${p.studentId}`}>Kitapçık ve form</Link>}</td>}
              </tr>)}
            </tbody>
          </table>
        </div>}
      {manager && !!exam.keys.length && <details className="card p-4">
        <summary className="cursor-pointer font-semibold">Cevap anahtarları</summary>
        <p className="my-2 text-sm text-lead">Anahtar düzeltmesi kayıtlı sonuçları yeniden puanlar. Soruyu iptal etmek için ? girin.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          {exam.keys.map((key) => <PeriodExamKey key={`${key.subjectId}:${key.version}`} examId={exam.id} subjectId={key.subjectId}
            name={key.name} current={key.key} version={key.version} original={exam.subjects.find((s) => s.id === key.subjectId)?.initialKey ?? key.key} choices={choices} />)}
        </div>
      </details>}
    </div>
  );
}
