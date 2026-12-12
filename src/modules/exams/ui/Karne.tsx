import { EXAM_TYPES, fmtDate, fmtNet, keyFor, levelStats, topicStatKey, topicStats } from "../domain";
import type { ExamReport as Report } from "../internal/results";
import QrCode from "@/shared/ui/QrCode";

type Row = Report["rows"][number];

/**
 * Yazdırılabilir öğrenci karnesi (A4).
 * `solutionUrl`: öğrencinin kişisel çözüm sayfası (yalnızca yanlış ve boşları); verilirse hata karnesinin yanına QR basılır.
 */
export default function Karne({ report, row, solutionUrl }: { report: Report; row: Row; solutionUrl?: string | null }) {
  const { exam, secs, general } = report;
  const individual = !!exam.targetStudentId;
  const cls = report.classAvg.get(row.classId);
  const classSize = cls?.size ?? 0;
  let offset = 0;
  const errors = secs.map((s) => {
    const start = offset;
    offset += s.count;
    const key = keyFor(s, row.booklet);
    const list: { q: number; given: string; correct: string }[] = [];
    for (let i = 0; i < s.count; i++) {
      const a = row.answers[start + i] ?? " ";
      if (a !== key[i]) list.push({ q: i + 1, given: a === " " ? "–" : a === "*" ? "Çift" : a, correct: key[i] ?? "?" });
    }
    return list;
  });
  const total = secs.reduce((a, s) => ({ q: a.q + s.count, d: a.d, y: a.y, b: a.b }), { q: 0, d: 0, y: 0, b: 0 });
  row.stats.forEach((s) => {
    total.d += s.d;
    total.y += s.y;
    total.b += s.b;
  });
  const maxSection = Math.max(...secs.map((s) => s.count));
  // Konu başarısı: öğrenci vs kurum
  const myTopics = topicStats(secs, [row], { byOutcome: true });
  const allTopics = new Map(topicStats(secs, report.rows, { byOutcome: true }).map((t) => [topicStatKey(t), t.rate]));
  const topicsBySection = secs
    .map((s) => ({ name: s.name, list: myTopics.filter((t) => t.section === s.name && t.total > 0) }))
    .filter((x) => x.list.length > 0);
  const weakTopics = myTopics.filter((t) => t.questions > 1 && t.total > 0 && t.rate < 50).sort((a, b) => a.rate - b.rate);
  const myLevels = levelStats(secs, [row]).filter((l) => l.total > 0);
  const allLevels = new Map(levelStats(secs, report.rows).map((l) => [l.level, l.rate]));

  return (
    <article className="karne mx-auto max-w-[210mm] bg-surface p-8 text-sm shadow-sm ring-1 ring-rule print:p-6 print:shadow-none print:ring-0">
      <header className="flex items-start justify-between border-b-4 border-brand-600 pb-3">
        <div>
          <div className="text-xs font-bold tracking-widest text-brand-600">DersTakip · Öğrenci Karnesi</div>
          <h1 className="text-xl font-extrabold">{exam.name}</h1>
          <div className="text-xs text-lead">
            {EXAM_TYPES[exam.type]?.label ?? exam.type} · {fmtDate(exam.date)} · {exam.wrongPer ? `${exam.wrongPer} yanlış 1 doğruyu götürür` : "yanlış götürmez"}
          </div>
        </div>
        <table className="text-xs">
          <tbody>
            <tr><td className="pr-2 text-lead">Ad Soyad</td><td className="font-bold">{row.name}</td></tr>
            <tr><td className="pr-2 text-lead">Numara</td><td className="num">{row.studentNo}</td></tr>
            <tr><td className="pr-2 text-lead">Sınıf</td><td>{row.className}</td></tr>
            <tr><td className="pr-2 text-lead">Kitapçık</td><td>{row.booklet}</td></tr>
          </tbody>
        </table>
      </header>

      <div className={`mt-4 grid gap-3 text-center ${individual ? "grid-cols-2" : "grid-cols-4"}`}>
        <Box label="Toplam net" value={fmtNet(row.totalNet)} big />
        <Box label="Tahmini puan" value={fmtNet(row.score)} big />
        {!individual && <Box label="Sınıf sırası" value={`${row.classRank} / ${classSize}`} />}
        {!individual && <Box label={`Kurum sırası · ilk %${row.percentile}`} value={`${row.rank} / ${general.n}`} />}
      </div>

      <h2 className="mt-5 mb-1 text-xs font-bold text-lead">Ders analizi</h2>
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="bg-graphite text-surface">
            {["Ders", "Soru", "Doğru", "Yanlış", "Boş", "Net", ...(individual ? [] : ["Sınıf ort.", "Kurum ort."])].map((h, i) => (
              <th key={h} className={`px-2 py-1.5 ${i ? "text-right" : "text-left"}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {secs.map((s, i) => {
            const st = row.stats[i];
            return (
              <tr key={s.name} className="border-b border-rule odd:bg-paper">
                <td className="px-2 py-1.5 font-semibold">{s.name}</td>
                <td className="px-2 py-1.5 text-right">{s.count}</td>
                <td className="px-2 py-1.5 text-right text-emerald-700">{st.d}</td>
                <td className="px-2 py-1.5 text-right text-red-700">{st.y}</td>
                <td className="px-2 py-1.5 text-right text-lead">{st.b}</td>
                <td className="px-2 py-1.5 text-right font-bold">{fmtNet(st.net)}</td>
                {!individual && <td className="px-2 py-1.5 text-right">{fmtNet(cls?.sections[i] ?? 0)}</td>}
                {!individual && <td className="px-2 py-1.5 text-right">{fmtNet(general.sections[i])}</td>}
              </tr>
            );
          })}
          <tr className="bg-mist font-bold">
            <td className="px-2 py-1.5">Toplam</td>
            <td className="px-2 py-1.5 text-right">{total.q}</td>
            <td className="px-2 py-1.5 text-right">{total.d}</td>
            <td className="px-2 py-1.5 text-right">{total.y}</td>
            <td className="px-2 py-1.5 text-right">{total.b}</td>
            <td className="px-2 py-1.5 text-right">{fmtNet(row.totalNet)}</td>
            {!individual && <td className="px-2 py-1.5 text-right">{fmtNet(cls?.total ?? 0)}</td>}
            {!individual && <td className="px-2 py-1.5 text-right">{fmtNet(general.total)}</td>}
          </tr>
        </tbody>
      </table>

      {!individual && <><h2 className="mt-5 mb-2 text-xs font-bold text-lead">Net karşılaştırma</h2>
      <div className="space-y-1.5">
        {secs.map((s, i) => (
          <div key={s.name} className="grid grid-cols-[120px_1fr] items-center gap-2 text-xs">
            <span className="truncate">{s.name}</span>
            <div className="space-y-0.5">
              <Bar value={row.stats[i].net} max={maxSection} cls="bg-graphite" label={fmtNet(row.stats[i].net)} />
              <Bar value={general.sections[i]} max={maxSection} cls="bg-slate-300" label={fmtNet(general.sections[i])} />
            </div>
          </div>
        ))}
        <div className="flex gap-4 pt-1 text-[10px] text-lead">
          <span><i className="mr-1 inline-block h-2 w-3 bg-graphite" />Öğrenci</span>
          <span><i className="mr-1 inline-block h-2 w-3 bg-slate-300" />Kurum ortalaması</span>
        </div>
      </div></>}

      <div className="mt-5 flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="mb-1 text-xs font-bold text-lead">Hata karnesi (yanlış ve boş sorular)</h2>
          <div className="space-y-1.5 text-xs">
            {secs.map((s, i) => (
              <div key={s.name} className="grid grid-cols-[120px_1fr] gap-2">
                <span className="font-semibold">{s.name}</span>
                <div className="flex flex-wrap gap-1">
                  {errors[i].length === 0 ? (
                    <span className="text-emerald-700">Hepsi doğru 🎉</span>
                  ) : (
                    errors[i].map((e) => (
                      <span key={e.q} className={`rounded px-1.5 py-0.5 ${e.given === "–" ? "bg-mist text-lead" : "bg-red-50 text-red-700"}`}>
                        {e.q}: {e.given}→{e.correct}
                      </span>
                    ))
                  )}
                </div>
              </div>
            ))}
            <p className="pt-1 text-[10px] text-lead">Biçim: soru no: verdiğiniz cevap → doğru cevap (– boş)</p>
          </div>
        </div>
        {solutionUrl && errors.some((e) => e.length) && (
          <div className="flex w-[26mm] shrink-0 flex-col items-center text-center">
            <QrCode text={solutionUrl} size="22mm" title="Yanlışlarının çözümleri" />
            <span className="mt-0.5 text-[9px] leading-tight">Yanlış ve boşlarının çözümleri</span>
          </div>
        )}
      </div>

      {myLevels.length > 0 && (
        <>
          <h2 className="mt-5 mb-1 text-xs font-bold text-lead">Bilişsel düzeye göre başarı</h2>
          <div className="grid grid-cols-4 gap-x-4 text-xs">
            {myLevels.map((l) => {
              const k = allLevels.get(l.level) ?? 0;
              return (
                <div key={l.level}>
                  <div className="flex justify-between">
                    <span>{l.level}</span>
                    <b className="tabular-nums">%{l.rate}</b>
                  </div>
                  <div className="relative mt-0.5 h-2 rounded bg-mist">
                    <div className={`h-full rounded ${l.rate < 50 ? "bg-red-400" : l.rate < 70 ? "bg-amber-400" : "bg-emerald-500"}`} style={{ width: `${l.rate}%` }} />
                    {!individual && <div className="absolute top-[-2px] h-3 w-0.5 bg-slate-700" style={{ left: `${k}%` }} />}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="pt-1 text-[10px] text-lead">Bilgi: hatırlama · Kavrama: anlama · Uygulama: problem çözme · Analiz: akıl yürütme{!individual && " · siyah çizgi: kurum ortalaması"}</p>
        </>
      )}

      {topicsBySection.length > 0 && (
        <>
          <h2 className="mt-5 mb-1 text-xs font-bold text-lead">Konu başarısı</h2>
          {weakTopics.length > 0 && (
            <p className="mb-2 rounded bg-red-50 px-2 py-1 text-xs text-red-800">
              <b>Öncelikli çalışılması gereken konular:</b> {weakTopics.slice(0, 6).map((t) => `${t.topic} (%${t.rate})`).join(", ")}
            </p>
          )}
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
            {topicsBySection.map((sec) => (
              <div key={sec.name} className="break-inside-avoid">
                <div className="mt-1 font-semibold">{sec.name}</div>
                {sec.list.map((t) => {
                  const key = topicStatKey(t);
                  const k = allTopics.get(key) ?? 0;
                  const color = t.questions === 1 ? "bg-graphite/60" : t.rate < 50 ? "bg-red-400" : t.rate < 70 ? "bg-amber-400" : "bg-emerald-500";
                  return (
                    <div key={key} className="grid grid-cols-[1fr_70px_34px] items-center gap-2">
                      <span className="truncate" title={t.topic}>{t.topic || "Kazanım"} · {t.questions} soru</span>
                      <div className="relative h-2 rounded bg-mist">
                        <div className={`h-full rounded ${color}`} style={{ width: `${t.rate}%` }} />
                        {!individual && <div className="absolute top-[-2px] h-3 w-0.5 bg-slate-700" style={{ left: `${k}%` }} />}
                      </div>
                      <span className="text-right tabular-nums">%{t.rate}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <p className="pt-1 text-[10px] text-lead">Çubuk: konudaki doğru oranı{!individual && " · siyah çizgi: kurum ortalaması"}</p>
        </>
      )}
    </article>
  );
}

function Box({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="border-t-2 border-graphite pt-1.5 pb-1">
      <div className={`num font-display font-semibold [font-stretch:85%] ${big ? "text-2xl" : "text-lg"}`}>{value}</div>
      <div className="text-[10px] text-lead">{label}</div>
    </div>
  );
}

function Bar({ value, max, cls, label }: { value: number; max: number; cls: string; label: string }) {
  return (
    <div className="flex items-center gap-1">
      <div className="h-2.5 flex-1 rounded bg-mist">
        <div className={`h-full rounded ${cls}`} style={{ width: `${Math.max(0, (value / max) * 100)}%` }} />
      </div>
      <span className="w-10 text-right tabular-nums text-[10px]">{label}</span>
    </div>
  );
}
