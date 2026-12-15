import Link from "next/link";
import { Empty, Kpi, td, th } from "@/shared/ui/kurum";
import ExportButton from "@/shared/ui/ExportButton";
import PrintButton from "@/shared/ui/PrintButton";
import { fmtDate, fmtNet } from "../domain";
import { periodExamSummary, sortPeriodCourses } from "../period-exam";
import type { PeriodExam } from "../server";

const sorts = [
  { value: "", label: "Ders sırası" },
  { value: "average", label: "En düşük ortalama" },
  { value: "pending", label: "En çok bekleyen sonuç" },
];

export default function PeriodExamAnalysis({ exam, subjectId, search = "", sort, href }: {
  exam: PeriodExam;
  subjectId?: string;
  search?: string;
  sort?: string;
  href: (subjectId?: string, sort?: string) => string;
}) {
  const summary = periodExamSummary(exam.subjects, exam.sections, exam.participants);
  const query = search.trim().toLocaleLowerCase("tr");
  const order = sorts.find(({ value }) => value === sort) ?? sorts[0];
  const courses = sortPeriodCourses(summary.courses.filter((course) => `${course.code} ${course.name}`.toLocaleLowerCase("tr").includes(query)), order.value);
  const course = courses.find((item) => item.id === subjectId && item.assigned > 0);
  const base = `/kurum/denemeler/${exam.id}`;
  const pending = summary.booklets - summary.results;
  const hasPrintBooklets = exam.sections.some((section) => section.items?.length);
  const counters = [
    { status: "booklets", label: hasPrintBooklets ? "Kitapçığı olan" : "Sınav kapsamında", value: summary.booklets, count: summary.booklets },
    { status: "recorded", label: "Sonucu kaydedilen", value: `${summary.results}/${summary.booklets}`, count: summary.results },
    { status: "pending", label: "Sonuç bekleyen", value: pending, count: pending },
    { status: "unassigned", label: "Kitapçık oluşmayan", value: summary.withoutBooklet, count: summary.withoutBooklet },
  ];
  const context = [exam.name, fmtDate(exam.date), `${exam.academicYear}–${exam.academicYear + 1}`, `${exam.term}. kayıt dönemi`];
  const students = course ? exam.participants.flatMap((participant) => {
    const index = participant.assigned.findIndex((section) => section.subjectId === course.id);
    if (index < 0) return [];
    const grade = participant.grades?.[index];
    const status = !grade ? "Sonuç bekleniyor" : grade.score === null ? "İptal" : "Puanlandı";
    return [{ id: participant.studentId, name: participant.studentName, no: participant.studentNo, grade, status }];
  }) : [];

  return (
    <section className="space-y-4" aria-labelledby="period-analysis-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="period-analysis-title" className="text-lg font-semibold">{course ? `${course.code} · ${course.name}` : "Ders özeti"}</h2>
          <p className="text-sm text-lead">{context.join(" · ")}</p>
          {query && <p className="text-sm text-lead">Ders araması: {search.trim()}</p>}
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {course && <Link className="btn-secondary" href={href(undefined, order.value)}>Ders özetine dön</Link>}
          {summary.results > 0 && <Link className="btn-secondary" href={`${base}/karneler`} prefetch={false}>Öğrenci karnelerini yazdır</Link>}
          {courses.length > 0 && <>
            <PrintButton label="Analiz raporunu yazdır" />
            <ExportButton
              label="Excel’e aktar"
              fileName={`${exam.name}_${exam.academicYear}_${exam.term}_ders-analizi`}
              headers={["Deneme", "Tarih", "Eğitim yılı", "Kayıt dönemi", ...(course
                ? ["Ders kodu", "Ders", "Öğrenci", "Numara", "Soru", "Doğru", "Yanlış", "Boş", "Puan (100 üzerinden)", "Durum"]
                : ["Ders kodu", "Ders", "Soru", "Atanan", "Sonucu kaydedilen", "Sonuç bekleyen", "Puanlanan", "Ortalama (100 üzerinden)"])]}
              rows={course ? students.map(({ name, no, grade, status }) => [...context, course.code, course.name, name, no,
                course.questions, grade?.d ?? null, grade?.y ?? null, grade?.b ?? null, grade?.score ?? null, status])
                : courses.map((item) => [...context, item.code, item.name, item.questions, item.assigned, item.received, item.assigned - item.received, item.scored, item.average])}
            />
          </>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {counters.map(({ status, label, value, count }) => count > 0 ? (
          <Link key={status} href={`${base}?status=${status}#sonuclar`} prefetch={false}
            className="rounded-md text-brand-700 underline-offset-4 hover:underline print:text-graphite print:no-underline"
            aria-label={`${label} ${count} öğrenciyi göster`}>
            <Kpi label={label} value={value} />
          </Link>
        ) : <Kpi key={status} label={label} value={value} />)}
      </div>
      {!course && courses.length > 1 && <nav className="no-print flex flex-wrap items-center gap-2" aria-label="Ders sıralaması">
        <span className="text-sm text-lead">Sırala</span>
        {sorts.map(({ value, label }) => <Link key={value} href={href(undefined, value)} aria-current={order.value === value ? "true" : undefined}
          className={order.value === value ? "btn-primary" : "btn-secondary"}>{label}</Link>)}
      </nav>}
      {course ? (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="px-3 py-2 text-left text-sm text-lead">
              {course.questions} soru · {course.scored}/{course.assigned} öğrenci puanlandı · Ortalama {course.average === null ? "—" : `${fmtNet(course.average)}/100`}
            </caption>
            <thead><tr>
              <th scope="col" className={`${th} pin`}>Öğrenci</th>
              {["Doğru", "Yanlış", "Boş", "Puan / 100", "Karne"].map((label) => <th scope="col" key={label} className={th}>{label}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-rule">
              {students.map(({ id, name, no, grade, status }) => <tr key={id}>
                <th scope="row" className={`${td} pin text-left font-medium`}>
                  <Link href={`${base}?student=${encodeURIComponent(id)}#sonuc`} className="text-brand-600 hover:underline">{name}</Link>
                  <span className="block text-xs text-lead">{no}</span>
                </th>
                <td className={td}>{grade?.d ?? "—"}</td><td className={td}>{grade?.y ?? "—"}</td><td className={td}>{grade?.b ?? "—"}</td>
                <td className={td}>{grade?.score != null ? fmtNet(grade.score) : status}</td>
                <td className={td}>{grade && <Link href={`${base}/karne/${encodeURIComponent(id)}`} prefetch={false} className="text-brand-600 hover:underline">Karneyi aç</Link>}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      ) : courses.length === 0 ? <Empty>{query ? "Aramaya uyan ders bulunamadı." : "Bu denemede ders kaydı yok."}</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr>
              <th scope="col" className={`${th} pin`}>Ders</th>
              {["Soru", "Sonuç / Atanan", "Bekleyen", "Ortalama / 100"].map((label) => <th scope="col" key={label} className={th}>{label}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-rule">
              {courses.map((item) => <tr key={item.id}>
                <th scope="row" className={`${td} pin text-left font-medium`}>
                  {item.assigned ? <Link className="text-brand-600 hover:underline" href={href(item.id, order.value)} prefetch={false}>{item.code} · {item.name}</Link> : `${item.code} · ${item.name}`}
                </th>
                <td className={td}>{item.questions || "Soru seti eksik"}</td>
                <td className={td}>{item.assigned ? `${item.received}/${item.assigned}` : "—"}</td>
                <td className={td}>{item.assigned ? item.assigned - item.received : "—"}</td>
                <td className={`${td} tabular-nums`}>
                  {item.average === null ? "—" : fmtNet(item.average)}
                  {item.assigned > 0 && <div className="text-xs text-lead">{item.scored} öğrenci puanlandı</div>}
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
