import Link from "next/link";
import OmrScanner from "@/shared/omr/OmrScanner";
import { scanNumber } from "@/shared/omr/session";
import { Empty, PageHeader, Tabs, th, td } from "@/shared/ui/kurum";
import { choicesFor, fmtDate } from "../domain";
import { periodExamFormSpec } from "../form-code";
import { examKeys } from "../omr";
import { periodResultStatus } from "../period-exam";
import type { PeriodExam } from "../server";
import { ymd } from "@/shared/date";
import PeriodExamActions from "./PeriodExamActions";
import PeriodExamAnalysis from "./PeriodExamAnalysis";
import PeriodExamEntry from "./PeriodExamEntry";
import PeriodExamKey from "./PeriodExamKey";

const resultFilters = [
  { key: "", label: "Tüm öğrenciler" },
  { key: "booklets", label: "Sınav kapsamında" },
  { key: "recorded", label: "Sonucu kaydedilen" },
  { key: "pending", label: "Sonuç bekleyen" },
  { key: "unassigned", label: "Kitapçık oluşmayan" },
];
const resultLabels = { recorded: "Sonuç kaydedildi", pending: "Sonuç bekleniyor", unassigned: "Kitapçık oluşmadı" };

export default function PeriodExamDetail({ exam, studentId, manager, canCopy, scan, analysis, subjectId, status, sort, view }: {
  exam: PeriodExam; studentId?: string; manager: boolean; canCopy: boolean; scan: boolean; analysis: boolean; subjectId?: string; status?: string; sort?: string; view?: string;
}) {
  const base = `/kurum/denemeler/${exam.id}`;
  const selected = exam.participants.find((p) => p.studentId === studentId);
  const hasBooklet = exam.sections.some((section) => section.items?.length);
  const students = exam.participants.map((participant) => ({ ...participant, status: periodResultStatus(participant) }));
  const ready = students.filter((p) => p.status !== "unassigned").length;
  const results = students.filter((p) => p.status === "recorded").length;
  const pending = students.filter((p) => p.status === "pending");
  // Optik girişte sıradaki iş: seçili öğrenciden sonra gelen ilk sonuç bekleyen öğrenci (sona gelince baştan).
  const at = selected ? students.findIndex((p) => p.studentId === selected.studentId) : -1;
  const nextPending = [...students.slice(at + 1), ...students.slice(0, at + 1)].find((p) => p.status === "pending" && p.studentId !== selected?.studentId);
  const filter = resultFilters.find(({ key }) => key === status) ?? resultFilters[0];
  const rows = students.filter((p) => !filter.key || (filter.key === "booklets" ? p.status !== "unassigned" : p.status === filter.key));
  const choices = choicesFor(exam.type);
  const studentNo = selected ? scanNumber(selected.studentNo) : "";
  const resultHref = (filterKey: string, student?: string, scanForm = false) => {
    const params = new URLSearchParams({ ...(filterKey ? { status: filterKey } : {}), ...(student ? { student } : {}), ...(scanForm ? { tab: "scan" } : {}) });
    return `${base}${params.size ? `?${params}` : ""}#${student ? "sonuc" : "sonuclar"}`;
  };
  const entryHref = resultHref(filter.key, selected?.studentId);
  const analysisHref = (subject?: string, order?: string, detail?: string) =>
    `${base}?${new URLSearchParams({ tab: "analysis", ...(subject ? { subject } : {}), ...(order ? { sort: order } : {}), ...(subject && detail ? { view: detail } : {}) })}`;
  const header = <>
    <PageHeader title={exam.name}
      sub={`${exam.archivedAt ? "Arşivde · " : ""}${fmtDate(exam.date)} · ${exam.academicYear}–${exam.academicYear + 1}, ${exam.term}. kayıt dönemi · ${results}/${ready} sonuç${pending.length ? ` · ${pending.length} sonuç bekleniyor` : ""}${hasBooklet ? "" : " · Geçmişten aktarıldı"}`}
      back={{ href: "/kurum/denemeler", label: "Denemeler" }}
      actions={<>
        {pending.length > 0 && !selected && <Link className="btn-primary" href={resultHref("pending", pending[0].studentId)}>Sonuç gir</Link>}
        {hasBooklet && ready > 0 && <Link className="btn-secondary" href={`${base}/kitapcik`}>Kitapçık ve optikleri yazdır</Link>}
        <PeriodExamActions examId={exam.id} name={exam.name} date={ymd(exam.date)} archived={!!exam.archivedAt} manager={manager} canCopy={canCopy} />
      </>} />
    <Tabs active={analysis ? "analysis" : "results"} tabs={[
      { key: "results", label: "Sonuçlar", href: entryHref },
      { key: "analysis", label: "Analiz", href: analysisHref() },
    ]} />
  </>;
  if (analysis) return <div className="space-y-4">{header}<PeriodExamAnalysis exam={exam} subjectId={subjectId} sort={sort} view={view} href={analysisHref} /></div>;
  return (
    <div className="space-y-4">
      {header}
      {selected && (
        <section id="sonuc" className="card space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">{selected.studentName} · {selected.studentNo}</h2>
            <div className="flex flex-wrap gap-2">
              {selected.answers !== null && selected.questionCount > 0 && <Link href={`${base}/karne/${selected.studentId}`} className="btn-primary" prefetch={false}>Karneyi aç</Link>}
              {nextPending && <Link href={resultHref(filter.key, nextPending.studentId, scan)} className="btn-secondary">Sonraki bekleyen öğrenci · {nextPending.studentName}</Link>}
              <Link href={`/kurum/ogrenciler/${selected.studentId}#donem-denemeleri`} className="btn-secondary">Öğrenci geçmişi</Link>
            </div>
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
                <Link className={scan ? "btn-secondary" : "btn-primary"} href={entryHref}>Elle gir</Link>
                <Link className={scan ? "btn-primary" : "btn-secondary"} href={resultHref(filter.key, selected.studentId, true)}>Bu öğrencinin formunu okut</Link>
              </nav>}
              {hasBooklet && scan && studentNo ? (
                <OmrScanner key={`optik:${selected.studentId}:${selected.version}`} spec={periodExamFormSpec(exam, selected, exam.formVersion)} keys={examKeys(selected.assigned, ["A"])} wrongPer={exam.wrongPer}
                  students={{ [studentNo]: selected.studentName }} existing={selected.version ? { [studentNo]: selected.version } : {}}
                  saveUrl={`/api/org/exams/personalized/${exam.id}/answers/${selected.studentId}`} resultsHref={entryHref} />
              ) : <PeriodExamEntry key={`${selected.studentId}:${selected.version}`} examId={exam.id} studentId={selected.studentId}
                sections={selected.assigned.map(({ name, count }) => ({ name, count }))} answers={selected.answers} version={selected.version} choices={choices} />}
            </>
          )}
        </section>
      )}
      <section id="sonuclar" className="scroll-mt-4 space-y-3" aria-label="Öğrenci sonuçları">
      {!students.length ? <Empty>Bu denemede katılımcı kaydı kalmadı.</Empty> : <>
        <nav className="no-print flex flex-wrap items-center gap-2" aria-label="Sonuç durumu">
          {resultFilters.map(({ key, label }) => <Link key={key} href={resultHref(key)} prefetch={false} aria-current={filter.key === key ? "true" : undefined}
            className={filter.key === key ? "btn-primary" : "btn-secondary"}>{label}</Link>)}
        </nav>
        {rows.length === 0 ? <Empty>Bu filtreye uyan öğrenci yok.</Empty> :
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="px-3 py-2 text-left text-sm text-lead">{filter.label} · {rows.length} öğrenci</caption>
            <thead><tr><th className={th}>Öğrenci</th><th className={th}>Soru</th><th className={th}>Durum</th>{hasBooklet && <th className={th}>Baskı</th>}</tr></thead>
            <tbody className="divide-y divide-rule">
              {rows.map((p) => <tr key={p.studentId}>
                <td className={td}><Link className="font-medium text-brand-600 hover:underline" href={resultHref(filter.key, p.studentId)}>{p.studentName} · {p.studentNo}</Link></td>
                <td className={td}>{p.questionCount || "—"}</td>
                <td className={td}>{resultLabels[p.status]}</td>
                {hasBooklet && <td className={td}>{p.questionCount > 0 && <Link className="text-brand-600 hover:underline" href={`${base}/kitapcik?student=${p.studentId}`}>Kitapçık ve form</Link>}</td>}
              </tr>)}
            </tbody>
          </table>
        </div>}
      </>}
      </section>
      {manager && !!exam.keys.length && <details id="cevap-anahtarlari" className="card scroll-mt-4 p-4">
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
