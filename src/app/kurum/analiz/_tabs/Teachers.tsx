import Link from "next/link";
import { EXAM_TYPES, fmtNet } from "@/modules/exams";
import { teacherPerformance } from "@/modules/reporting/server";
import { Empty, td, th } from "@/shared/ui/kurum";
import ExportButton from "@/shared/ui/ExportButton";
import Signed from "./Signed";

/* ============================ Öğretmen & ders performansı ============================ */

export default async function Teachers({ ownerId }: { ownerId: string }) {
  const { teachers, rows, unmatched, year, lessons, exams } = await teacherPerformance(ownerId);
  const yearLabel = year ? `${year.year}–${year.year + 1} eğitim yılı` : "";
  if (!lessons) return <Empty>
    {yearLabel ? `Aktif eğitim yılında tanımlı ders yok (${yearLabel}).` : "Tanımlı ders yok."} <Link href="/kurum/dersler" className="font-semibold text-brand-700 underline">Derslere git</Link>
  </Empty>;
  if (!exams) return <Empty>{yearLabel ? `${yearLabel} içinde s` : "S"}onucu girilmiş sınav yok. Dersler, bağlı sınavlarla ya da aynı adlı sınav bölümüyle eşleşir.</Empty>;

  const assignedCount = teachers.filter((t) => !t.unassigned).length;
  const unassignedCount = teachers.find((t) => t.unassigned)?.rows.length ?? 0;
  const matchSummary = assignedCount > 0 && unassignedCount > 0
    ? ` ${assignedCount} öğretmenin dersi ve sorumlusu atanmamış ${unassignedCount} ders eşleşti.`
    : assignedCount > 0
      ? ` ${assignedCount} öğretmenin dersi eşleşti.`
      : unassignedCount > 0
        ? ` Sorumlusu atanmamış ${unassignedCount} ders eşleşti.`
        : "";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-lead">
          {yearLabel && `${yearLabel} · `}{lessons} sınıf–ders kaydı, sınıfın girdiği {exams} sınavın ilgili bölümüyle karşılaştırılır.{matchSummary}
        </p>
        {rows.length > 0 && <div className="no-print">
        <ExportButton
          fileName="ogretmen_ders_performansi"
          headers={["Öğretmen", "Branş", "Sınıf", "Ders", "Deneme bölümü", "Tür", "Deneme sayısı", "İlk deneme", "İlk ort. net", "Son deneme", "Son ort. net", "Değişim", "Kurum ort. (son)", "Kurum farkı", "Başarı %"]}
          rows={rows.map((r) => [
            r.teacher,
            r.branch,
            r.className,
            r.subject,
            r.section,
            EXAM_TYPES[r.type]?.label ?? r.type,
            r.exams,
            r.firstExam,
            r.first,
            r.lastExam,
            r.last,
            r.change,
            r.instAvg,
            r.diff,
            r.success,
          ])}
        />
        </div>}
      </div>

      {!teachers.length && <Empty>Derslerle eşleşen sınav bölümü bulunamadı. Ders adlarını aşağıdaki listeden kontrol edin.</Empty>}

      {teachers.map((t) => (
        <div key={t.id} className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule/70 bg-paper px-4 py-3">
            <div>
              <b>{t.name}</b>{t.branch && <span className="text-sm text-lead"> · {t.branch}</span>}
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-lead">
              <span>Ort. gelişim: {t.avgChange === null ? "—" : <Signed v={t.avgChange} />}</span>
              <span>Kurum ort. farkı: {t.avgDiff === null ? "—" : <Signed v={t.avgDiff} />}</span>
              <span>Ort. başarı: <b>{t.avgSuccess === null ? "—" : `%${t.avgSuccess}`}</b></span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className={`${th} pin`}>Sınıf</th>
                  <th className={th}>Ders → bölüm</th>
                  <th className={th}>Tür</th>
                  <th className={`${th} text-right`}>İlk deneme</th>
                  <th className={`${th} text-right`}>Son deneme</th>
                  <th className={`${th} text-right`}>Değişim</th>
                  <th className={`${th} text-right`}>Kurum farkı</th>
                  <th className={th}>Başarı (net/soru)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {t.rows.map((r, i) => (
                  <tr key={i}>
                    <td className={`${td} pin font-medium`}>{r.className}</td>
                    <td className={td}>
                      {r.subject}
                      {r.section !== r.subject && <span className="text-xs text-lead"> → {r.section}</span>}
                    </td>
                    <td className={td}>{EXAM_TYPES[r.type]?.label ?? r.type}</td>
                    <td className={`${td} text-right tabular-nums`}>
                      {r.first === null ? "—" : fmtNet(r.first)}
                      <div className="text-[10px] text-lead">{r.firstExam} · {r.exams} deneme</div>
                    </td>
                    <td className={`${td} text-right tabular-nums`}>
                      <b>{r.last === null ? "—" : fmtNet(r.last)}</b>
                      <div className="text-[10px] text-lead">{r.lastExam} · {r.count} soru</div>
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{r.change === null ? <span className="text-xs text-lead">tek deneme</span> : <Signed v={r.change} />}</td>
                    <td className={`${td} text-right tabular-nums`}>{r.diff === null ? "—" : <Signed v={r.diff} />}</td>
                    <td className={`${td} w-44`}>
                      {r.success === null ? "—" : (
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded bg-mist">
                            <div className={r.success < 40 ? "h-full bg-red-400" : r.success < 60 ? "h-full bg-amber-400" : "h-full bg-emerald-500"} style={{ width: `${Math.max(0, r.success)}%` }} />
                          </div>
                          <span className="w-9 text-right text-xs font-semibold">%{r.success}</span>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {unmatched.length > 0 && (
        <div className="card p-4 text-sm">
          <h3 className="card-title">Eşleşmeyen dersler</h3>
          <p className="mt-1 text-xs text-lead">
            Bu derslere karşılık gelen bir deneme bölümü bulunamadı (ders adı ile bölüm adı eşleşmiyor veya sınıf bu derse ait bölüm içeren denemeye girmedi).
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {unmatched.map((u, i) => (
              <li key={i} className="badge bg-mist text-graphite/90">
                {u.teacher} · {u.className} · {u.subject}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-lead">
        Eşleşme: doğrudan bir derse bağlanmış sınavlar o dersle, diğer sınavlar ders adı ile bölüm adı karşılaştırılarak eşlenir (“Temel Matematik” → Matematik, “T.C. İnkılap Tarihi” → İnkılap Tarihi gibi takma adlar tanınır; dışarıda alınan dersler ve etütler hariçtir). Değişim, sınıfın o türdeki ilk ve son sınavındaki bölüm ortalama neti arasındaki farktır.
      </p>
    </div>
  );
}
