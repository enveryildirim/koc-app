import FilterPanel from "@/shared/ui/FilterPanel";
import DroppedFilters from "./DroppedFilters";
import Link from "next/link";
import { fmtDate, fmtNet } from "@/modules/exams";
import { periodCourseComparison } from "@/modules/exams/period-exam";
import { findPeriodExam, type listPeriodExamReports, type PeriodExam } from "@/modules/exams/server";
import PeriodExamAnalysis from "@/modules/exams/ui/PeriodExamAnalysis";
import ExportButton from "@/shared/ui/ExportButton";
import { Empty, td, th } from "@/shared/ui/kurum";

/**
 * Raporlar → Dönem denemeleri: seçili denemenin ders özeti ve isteğe bağlı olarak ikinci bir denemeyle ders bazında karşılaştırma.
 * Karşılaştırmada her ortalama kendi puanlanan öğrencileriyle, gelişim farkı yalnızca iki denemede de puanı olanlarla hesaplanır.
 */
export default async function PeriodReports({ ownerId, year, exams, term, examId, compareId, subjectId, search = "", sort, view }: {
  ownerId: string;
  year?: { id: string; year: number } | null;
  exams: Awaited<ReturnType<typeof listPeriodExamReports>>;
  term?: string;
  examId?: string;
  compareId?: string;
  subjectId?: string;
  search?: string;
  sort?: string;
  view?: string;
}) {
  const yearExams = year ? exams.filter((exam) => exam.academicYear === year.year) : exams;
  const terms = [...new Set(yearExams.map((exam) => exam.term))].sort((a, b) => a - b);
  const activeTerm = terms.find((value) => String(value) === term);
  const choices = activeTerm ? yearExams.filter((exam) => exam.term === activeTerm) : yearExams;
  const picked = choices.find((exam) => exam.id === examId) ?? choices.find((exam) => exam.results > 0) ?? choices[0];
  const other = choices.find((exam) => exam.id === compareId && exam.id !== picked?.id);
  const [exam, compared] = await Promise.all([
    picked ? findPeriodExam(ownerId, picked.id) : null,
    other ? findPeriodExam(ownerId, other.id) : null,
  ]);
  const yearId = year?.id ?? "all";
  const href = (subject?: string, order?: string, detail?: string) => `/kurum/analiz?${new URLSearchParams({
    tab: "period", year: yearId, ...(activeTerm ? { term: String(activeTerm) } : {}),
    ...(picked ? { exam: picked.id } : {}), ...(other ? { compare: other.id } : {}), ...(search ? { q: search } : {}),
    ...(subject ? { subject } : {}), ...(order ? { sort: order } : {}), ...(subject && detail ? { view: detail } : {}),
  })}`;

  if (!picked || !exam) return <Empty>Seçilen yıllarda dönem denemesi kaydı yok.</Empty>;
  const dropped = [
    ...(term && !activeTerm ? ["kayıt dönemi"] : []),
    ...(examId && examId !== picked.id ? ["seçili deneme"] : []),
    ...(compareId && !other ? ["karşılaştırılan deneme"] : []),
  ];
  const summary = [activeTerm ? `${activeTerm}. kayıt dönemi` : "Tüm dönemler", picked.name, ...(other ? [`↔ ${other.name}`] : []), ...(search ? [`“${search}”`] : [])].join(" · ");
  return (
    <div className="space-y-4">
      <DroppedFilters items={dropped} />
      <FilterPanel summary={summary}>
      <form action="/kurum/analiz" className="card flex flex-wrap items-end gap-3 p-4">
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
        {choices.length > 1 && <label className="grid min-w-0 gap-1 text-sm">Karşılaştır
          <select name="compare" className="input" defaultValue={other?.id ?? ""}>
            <option value="">Karşılaştırma yok</option>
            {choices.filter((item) => item.id !== picked.id).map((item) => <option key={item.id} value={item.id}>{item.name} · {fmtDate(item.date)}</option>)}
          </select>
        </label>}
        <label className="grid gap-1 text-sm">Ders ara
          <input name="q" className="input" defaultValue={search} placeholder="Ders adı veya kodu" maxLength={100} />
        </label>
        <button className="btn-primary">Uygula</button>
        <Link href={`/kurum/denemeler/${exam.id}?tab=analysis`} className="btn-secondary">Deneme detayına git</Link>
      </form>
      </FilterPanel>
      {compared && <Comparison first={exam} second={compared} search={search} />}
      <PeriodExamAnalysis exam={exam} subjectId={subjectId} search={search} sort={sort} view={view} href={href} />
    </div>
  );
}

function Comparison({ first, second, search }: { first: PeriodExam; second: PeriodExam; search: string }) {
  const [earlier, later] = first.date <= second.date ? [first, second] : [second, first];
  const needle = search.trim().toLocaleLowerCase("tr");
  const rows = periodCourseComparison(earlier, later).filter((row) => !needle || `${row.code} ${row.name}`.toLocaleLowerCase("tr").includes(needle));
  const average = (value: number | null, n: number) => value === null ? "—" : `${fmtNet(value)} (${n} öğr.)`;
  const delta = (value: number | null) => value === null ? "—" : `${value > 0 ? "+" : ""}${fmtNet(value)} puan`;
  return (
    <section className="space-y-2" aria-labelledby="period-comparison">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="period-comparison" className="text-lg font-semibold">Gelişim · {earlier.name} → {later.name}</h2>
          <p className="text-sm text-lead">Ortalamalar her denemenin kendi puanlanan öğrencileriyle. Fark yalnızca iki denemede de puanı olan öğrencilerle hesaplanır.</p>
        </div>
        {rows.length > 0 && <ExportButton label="Excel’e aktar" fileName={`${earlier.name}_${later.name}_gelisim`}
          headers={["Ders kodu", "Ders", `${earlier.name} ortalama`, `${earlier.name} puanlanan`, `${later.name} ortalama`, `${later.name} puanlanan`, "İki denemede de puanlanan", "Fark (puan)"]}
          rows={rows.map((row) => [row.code, row.name, row.first.average, row.first.scored, row.second.average, row.second.scored, row.common, row.delta])} />}
      </div>
      {!rows.length ? <Empty>İki denemede ortak ders yok{needle ? " ya da aramaya uyan ders bulunamadı" : ""}.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr>
              <th scope="col" className={`${th} pin`}>Ders</th>
              {[`${earlier.name} · ort. / 100`, `${later.name} · ort. / 100`, "Gelişim"].map((label) => <th scope="col" key={label} className={th}>{label}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-rule">
              {rows.map((row) => <tr key={row.id}>
                <th scope="row" className={`${td} pin text-left font-medium`}>{row.code} · {row.name}</th>
                <td className={`${td} tabular-nums`}>{average(row.first.average, row.first.scored)}</td>
                <td className={`${td} tabular-nums`}>{average(row.second.average, row.second.scored)}</td>
                <td className={`${td} tabular-nums`}>{row.common ? <><b>{delta(row.delta)}</b> <span className="text-lead">· {row.common} ortak öğrenci</span></> : <span className="text-lead">Ortak puanlanan öğrenci yok</span>}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
