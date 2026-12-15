import Link from "next/link";
import { Empty, Kpi, td, th } from "@/shared/ui/kurum";
import ExportButton from "@/shared/ui/ExportButton";
import PrintButton from "@/shared/ui/PrintButton";
import { choicesFor, fmtDate, fmtNet, sectionResponses } from "../domain";
import { ITEM_FLAGS, ITEM_RULES, itemAnalysis } from "../items";
import { periodCourseAnswers, periodExamSummary, sortPeriodCourses } from "../period-exam";
import type { PeriodExam } from "../server";

const sorts = [
  { value: "", label: "Ders sırası" },
  { value: "average", label: "En düşük ortalama" },
  { value: "pending", label: "En çok bekleyen sonuç" },
];

const views = [
  { key: "", label: "Öğrenciler" },
  { key: "items", label: "Soru analizi" },
  { key: "topics", label: "Kazanım" },
];

/**
 * Seçili dersin soru istatistiği: yalnızca o soru setini alıp sonucu kaydedilen öğrenciler. Soru sırası ders setindeki sıradır.
 * Az yanıtta (ITEM_RULES.minN altı) ayırt edicilik uyarısı gösterilmez; anahtar uyarısı her zaman gösterilir.
 */
function courseItems(exam: PeriodExam, subjectId: string) {
  const section = exam.sections.find((s) => s.subjectId === subjectId);
  const responses = periodCourseAnswers(exam.participants, subjectId);
  if (!section || !responses.length) return { responses: 0, items: [] };
  const stats = itemAnalysis([section], responses, choicesFor(exam.type)).items;
  const enough = responses.length >= ITEM_RULES.minN;
  const items = Array.from({ length: section.count }, (_, index) => {
    const marks = responses.map((r) => sectionResponses(section, "A", r.answers, 0)[index]).filter((r) => r.status !== "unscored");
    const wrong = new Map<string, number>();
    for (const r of marks) if (r.status === "wrong") wrong.set(r.answer, (wrong.get(r.answer) ?? 0) + 1);
    const common = [...wrong].sort((a, b) => b[1] - a[1])[0];
    const flag = stats[index]?.flag;
    return {
      order: index + 1, key: section.keyA[index] ?? "", topic: section.topics?.[index] ?? "", cancelled: !marks.length && responses.length > 0,
      n: marks.length, correct: marks.filter((r) => r.status === "correct").length, blank: marks.filter((r) => r.status === "blank").length,
      common: common ? { letter: common[0] === "*" ? "Çift işaret" : common[0], count: common[1] } : null,
      warning: flag && (flag === "KEY" || enough) ? ITEM_FLAGS[flag] : null,
    };
  });
  return { responses: responses.length, items };
}

export default function PeriodExamAnalysis({ exam, subjectId, search = "", sort, view: askedView, href }: {
  exam: PeriodExam;
  subjectId?: string;
  search?: string;
  sort?: string;
  view?: string;
  href: (subjectId?: string, sort?: string, view?: string) => string;
}) {
  const summary = periodExamSummary(exam.subjects, exam.sections, exam.participants);
  const query = search.trim().toLocaleLowerCase("tr");
  const order = sorts.find(({ value }) => value === sort) ?? sorts[0];
  const courses = sortPeriodCourses(summary.courses.filter((course) => `${course.code} ${course.name}`.toLocaleLowerCase("tr").includes(query)), order.value);
  const course = courses.find((item) => item.id === subjectId && item.assigned > 0);
  const view = views.find(({ key }) => key === askedView)?.key ?? "";
  const detail = course && view ? courseItems(exam, course.id) : null;
  const topics = detail ? [...detail.items.filter((item) => !item.cancelled).reduce((map, item) => {
    const row = map.get(item.topic) ?? { topic: item.topic, questions: 0, n: 0, correct: 0 };
    row.questions++;
    row.n += item.n;
    row.correct += item.correct;
    return map.set(item.topic, row);
  }, new Map<string, { topic: string; questions: number; n: number; correct: number }>()).values()].sort((a, b) => (a.topic ? 0 : 1) - (b.topic ? 0 : 1) || a.correct / (a.n || 1) - b.correct / (b.n || 1)) : [];
  const linked = detail ? detail.items.filter((item) => item.topic && !item.cancelled).length : 0;
  const counted = detail ? detail.items.filter((item) => !item.cancelled).length : 0;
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
          {course && view === "items" && <Link className="btn-secondary" href={`${base}#cevap-anahtarlari`}>Anahtarı kontrol et</Link>}
          {summary.results > 0 && <Link className="btn-secondary" href={`${base}/karneler`} prefetch={false}>Öğrenci karnelerini yazdır</Link>}
          {courses.length > 0 && <>
            <PrintButton label="Analiz raporunu yazdır" />
            <ExportButton
              label="Excel’e aktar"
              fileName={`${exam.name}_${exam.academicYear}_${exam.term}_${course ? `${course.code}_${view || "ogrenciler"}` : "ders-analizi"}`}
              headers={["Deneme", "Tarih", "Eğitim yılı", "Kayıt dönemi", ...(!course
                ? ["Ders kodu", "Ders", "Soru", "Atanan", "Sonucu kaydedilen", "Sonuç bekleyen", "Puanlanan", "Ortalama (100 üzerinden)"]
                : view === "items" ? ["Ders kodu", "Ders", "Setteki sıra", "Cevap", "Kazanım", "Yanıtlayan", "Doğru", "Boş", "Doğru %", "En çok seçilen yanlış", "Uyarı"]
                : view === "topics" ? ["Ders kodu", "Ders", "Kazanım", "Soru", "Yanıt", "Doğru %"]
                : ["Ders kodu", "Ders", "Öğrenci", "Numara", "Soru", "Doğru", "Yanlış", "Boş", "Puan (100 üzerinden)", "Durum"])]}
              rows={!course ? courses.map((item) => [...context, item.code, item.name, item.questions, item.assigned, item.received, item.assigned - item.received, item.scored, item.average])
                : view === "items" ? (detail?.items ?? []).map((item) => [...context, course.code, course.name, item.order, item.cancelled ? "İptal" : item.key, item.topic,
                  item.n, item.correct, item.blank, item.n ? Math.round(item.correct * 100 / item.n) : null, item.common ? `${item.common.letter} (${item.common.count})` : "", item.warning ?? ""])
                : view === "topics" ? topics.map((row) => [...context, course.code, course.name, row.topic || "Kazanım bağı yok", row.questions, row.n, row.n ? Math.round(row.correct * 100 / row.n) : null])
                : students.map(({ name, no, grade, status }) => [...context, course.code, course.name, name, no,
                  course.questions, grade?.d ?? null, grade?.y ?? null, grade?.b ?? null, grade?.score ?? null, status])}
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
      {course && <nav className="no-print flex flex-wrap gap-2" aria-label="Ders görünümü">
        {views.map(({ key, label }) => <Link key={key} href={href(course.id, order.value, key)} aria-current={view === key ? "true" : undefined}
          className={view === key ? "btn-primary" : "btn-secondary"}>{label}</Link>)}
      </nav>}
      {course && detail && !detail.responses ? <Empty>Bu derste henüz kaydedilmiş sonuç yok.</Empty> : course && view === "items" && detail ? (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="px-3 py-2 text-left text-sm text-lead">
              {detail.responses} öğrencinin cevabı · Sıra ders setindeki sıradır; öğrencinin kitapçığındaki numara farklı olabilir.
              {detail.responses < ITEM_RULES.minN && ` Az yanıt: ayırt edicilik ve zorluk sınıfı ${ITEM_RULES.minN} öğrenciden sonra gösterilir.`}
            </caption>
            <thead><tr>{["Sıra", "Cevap", "Kazanım", "Doğru", "Boş", "En çok seçilen yanlış", "Uyarı"].map((label) => <th scope="col" key={label} className={th}>{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-rule">
              {detail.items.map((item) => <tr key={item.order}>
                <th scope="row" className={`${td} text-left tabular-nums`}>{item.order}</th>
                <td className={td}>{item.cancelled ? "İptal" : item.key}</td>
                <td className={`${td} text-lead`}>{item.topic || "—"}</td>
                <td className={`${td} tabular-nums`}>{item.cancelled ? "—" : <>{item.correct}/{item.n} <span className="text-lead">· %{item.n ? Math.round(item.correct * 100 / item.n) : 0}</span></>}</td>
                <td className={`${td} tabular-nums`}>{item.cancelled ? "—" : item.blank}</td>
                <td className={td}>{item.common ? `${item.common.letter} · ${item.common.count} öğrenci` : "—"}</td>
                <td className={`${td} ${item.warning ? "text-amber-800" : ""}`}>{item.warning ?? ""}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      ) : course && view === "topics" && detail ? (
        <div className="space-y-2">
          <p className="text-sm text-lead">{linked}/{counted} soru kazanımla eşleşti. Başarı yalnızca bu dersin sonucu kaydedilen {detail.responses} öğrencisiyle hesaplanır.</p>
          {!linked ? <Empty>Bu ders setindeki sorularda kazanım bilgisi yok. Soru havuzunda soruların konusunu girerseniz sonraki denemelerde kazanım analizi oluşur.</Empty> :
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr>{["Kazanım", "Soru", "Yanıt", "Doğru %"].map((label) => <th scope="col" key={label} className={th}>{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-rule">
                {topics.map((row) => <tr key={row.topic || "_"}>
                  <th scope="row" className={`${td} text-left font-medium ${row.topic ? "" : "text-lead"}`}>{row.topic || "Kazanım bağı yok"}</th>
                  <td className={`${td} tabular-nums`}>{row.questions}</td>
                  <td className={`${td} tabular-nums`}>{row.n}</td>
                  <td className={`${td} tabular-nums`}>%{row.n ? Math.round(row.correct * 100 / row.n) : 0}</td>
                </tr>)}
              </tbody>
            </table>
          </div>}
        </div>
      ) : course ? (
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
