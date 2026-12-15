import Link from "next/link";
import { fmtDate } from "@/modules/exams";
import { findPeriodExam, type listPeriodExamReports } from "@/modules/exams/server";
import PeriodExamAnalysis from "@/modules/exams/ui/PeriodExamAnalysis";
import { Empty } from "@/shared/ui/kurum";

export default async function PeriodReports({ ownerId, year, exams, term, examId, subjectId, search = "", sort }: {
  ownerId: string;
  year?: { id: string; year: number } | null;
  exams: Awaited<ReturnType<typeof listPeriodExamReports>>;
  term?: string;
  examId?: string;
  subjectId?: string;
  search?: string;
  sort?: string;
}) {
  const yearExams = year ? exams.filter((exam) => exam.academicYear === year.year) : exams;
  const terms = [...new Set(yearExams.map((exam) => exam.term))].sort((a, b) => a - b);
  const activeTerm = terms.find((value) => String(value) === term);
  const choices = activeTerm ? yearExams.filter((exam) => exam.term === activeTerm) : yearExams;
  const picked = choices.find((exam) => exam.id === examId) ?? choices.find((exam) => exam.results > 0) ?? choices[0];
  const exam = picked ? await findPeriodExam(ownerId, picked.id) : null;
  const yearId = year?.id ?? "all";
  const href = (subject?: string, order?: string) => `/kurum/analiz?${new URLSearchParams({
    tab: "period", year: yearId, ...(activeTerm ? { term: String(activeTerm) } : {}),
    ...(picked ? { exam: picked.id } : {}), ...(search ? { q: search } : {}), ...(subject ? { subject } : {}), ...(order ? { sort: order } : {}),
  })}`;

  if (!picked || !exam) return <Empty>Seçilen yıllarda dönem denemesi kaydı yok.</Empty>;
  return (
    <div className="space-y-4">
      <form action="/kurum/analiz" className="no-print card flex flex-wrap items-end gap-3 p-4">
        <input type="hidden" name="tab" value="period" />
        <input type="hidden" name="year" value={yearId} />
        {(sort === "average" || sort === "pending") && <input type="hidden" name="sort" value={sort} />}
        <label className="grid gap-1 text-sm">Kayıt dönemi
          <select name="term" className="input" defaultValue={activeTerm ?? ""}>
            <option value="">Tüm dönemler</option>
            {terms.map((value) => <option key={value} value={value}>{value}. kayıt dönemi</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm">Deneme
          <select name="exam" className="input" defaultValue={picked.id}>
            {choices.map((item) => <option key={item.id} value={item.id}>{item.name} · {fmtDate(item.date)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Ders ara
          <input name="q" className="input" defaultValue={search} placeholder="Ders adı veya kodu" maxLength={100} />
        </label>
        <button className="btn-primary">Uygula</button>
        <Link href={`/kurum/denemeler/${exam.id}?tab=analysis`} className="btn-secondary">Deneme detayına git</Link>
      </form>
      <PeriodExamAnalysis exam={exam} subjectId={subjectId} search={search} sort={sort} href={href} />
    </div>
  );
}
