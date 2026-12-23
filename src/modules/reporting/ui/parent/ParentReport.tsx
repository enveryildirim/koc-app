import { fmtDay } from "@/shared/date";
import { ABSENCE_STATUS, SCHOOL_PASS_SCORE, SCHOOL_RISK, formatSchoolScore } from "@/modules/enrollment";
import { EXAM_TYPES, fmtDate, fmtNet } from "@/modules/exams";
import { ATTENDANCE } from "@/modules/schedule";
import { statusesFor } from "@/modules/homework";
import { ASSESSMENT_TYPES, fmtPercent, percentTone } from "@/modules/assessment";
import { formatOfficialScore, officialOutcome, OFFICIAL_OUTCOME_LABELS } from "@/modules/enrollment";
import type { ParentReport } from "../../internal/parentReport";
import { READINESS_LABELS } from "../../readiness";

/** Veliye gösterilen dönem karnesi (deneme + sözlü/yazılı + ödev + devam). Hem herkese açık sayfada hem kurum önizlemesinde kullanılır. */
export default function ParentReport({ r }: { r: ParentReport }) {
  const last = r.exams[r.exams.length - 1];
  const prev = last?.individual ? undefined : r.exams.filter((e) => !e.individual && e.type === last?.type).slice(-2)[0];
  const trend = last && prev && prev !== last ? last.totalNet - prev.totalNet : null;
  // Yalnızca dönem denemesine giren (AÖL) öğrencide ilk kutu son dönem denemesinin ders ortalamasını gösterir.
  const lastPeriod = last ? undefined : r.periodExams[r.periodExams.length - 1];
  const periodScores = lastPeriod?.courses.flatMap((c) => c.score === null ? [] : [c.score]) ?? [];
  const periodAverage = periodScores.length ? periodScores.reduce((a, b) => a + b, 0) / periodScores.length : null;

  return (
    <article className="karne mx-auto max-w-[210mm] bg-surface p-6 text-sm shadow-sm ring-1 ring-rule sm:p-8 print:p-6 print:shadow-none print:ring-0">
      <header className="border-b-4 border-brand-600 pb-3">
        <div className="text-xs font-bold tracking-widest text-brand-600">{r.institution} · Veli Bilgilendirme Karnesi</div>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-xl font-extrabold">{r.student.name}</h1>
            <div className="text-xs text-lead">
              No: {r.student.studentNo} · Sınıf: {r.student.className}
              {r.student.parentName && ` · Sayın ${r.student.parentName}`}
            </div>
          </div>
          <div className="text-right text-xs text-lead">
            Dönem
            <div className="font-semibold text-graphite">{fmtDate(r.period.from)} – {fmtDate(r.period.to)}</div>
          </div>
        </div>
      </header>

      <div className="mt-4 grid grid-cols-3 gap-2 text-center sm:gap-3">
        {lastPeriod ? <Box
          label="Son dönem denemesi"
          value={periodAverage === null ? "—" : fmtNet(periodAverage)}
          hint={`${lastPeriod.name} · ders ortalaması / 100`}
          tone="brand"
        /> : <Box
          label="Son deneme neti"
          value={last ? fmtNet(last.totalNet) : "—"}
          hint={last ? (trend === null ? last.name : `${trend >= 0 ? "▲" : "▼"} ${fmtNet(Math.abs(trend))} önceki denemeye göre`) : "Bu dönemde deneme yok"}
          tone={trend === null ? "brand" : trend >= 0 ? "good" : "bad"}
        />}
        <Box
          label="Derse devam"
          value={r.attendance.rate === null ? "—" : `%${r.attendance.rate}`}
          hint={`${r.attendance.counts.ABSENT} ders gelmedi · ${r.attendance.counts.LATE} geç`}
          tone={r.attendance.rate === null ? "brand" : r.attendance.rate >= 90 ? "good" : r.attendance.rate >= 80 ? "warn" : "bad"}
        />
        <Box
          label="Ödev yapma"
          value={r.homework.rate === null ? "—" : `%${r.homework.rate}`}
          hint={`${r.homework.counts.DONE} yaptı · ${r.homework.counts.PARTIAL} eksik · ${r.homework.counts.NOT_DONE} yapmadı`}
          tone={r.homework.rate === null ? "brand" : r.homework.rate >= 80 ? "good" : r.homework.rate >= 60 ? "warn" : "bad"}
        />
      </div>

      {r.student.note && (
        <section className="mt-5 rounded-lg bg-amber-50 p-4 ring-1 ring-amber-200">
          <h2 className="text-xs font-bold text-amber-800">Öğretmen görüşü</h2>
          <p className="mt-1 whitespace-pre-line text-graphite">{r.student.note}</p>
        </section>
      )}

      {r.school && (r.school.subjects.length > 0 || r.school.absence.excused + r.school.absence.unexcused > 0) && <SchoolRecords s={r.school} />}

      {r.preparation && r.preparation.courses.length > 0 && <Preparation p={r.preparation} />}

      {r.upcoming.length > 0 && (
        <Section title="Yaklaşanlar (30 gün)">
          <ul className="divide-y divide-rule/70 text-xs">
            {r.upcoming.map((u) => (
              <li key={u.key} className="flex items-start gap-3 py-1.5">
                <span className="w-28 shrink-0 font-medium">
                  {fmtDate(u.start)}
                  {u.end !== u.start && ` – ${fmtDate(u.end)}`}
                </span>
                <span className={`badge shrink-0 ${UPCOMING[u.kind]?.cls ?? "bg-mist text-graphite/90"}`}>{UPCOMING[u.kind]?.label ?? "Etkinlik"}</span>
                <span>
                  {u.title}
                  {u.note && <span className="block text-lead">{u.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {r.periodExams.length > 0 && (
        <Section title="Dönem denemeleri">
          <div className="space-y-3">
            {r.periodExams.map((e) => (
              <div key={e.examId} className="overflow-hidden rounded-lg ring-1 ring-rule">
                <div className="bg-paper px-3 py-2">
                  <b>{e.name}</b>
                  <span className="ml-2 text-xs text-lead">{fmtDate(e.date)}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="text-lead">
                      <tr>
                        <th className="px-3 py-1.5 text-left font-medium">Ders</th>
                        <th className="px-2 py-1.5 text-right font-medium">Soru</th>
                        <th className="px-2 py-1.5 text-right font-medium">D</th>
                        <th className="px-2 py-1.5 text-right font-medium">Y</th>
                        <th className="px-2 py-1.5 text-right font-medium">B</th>
                        <th className="px-3 py-1.5 text-right font-medium">Puan / 100</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule/70">
                      {e.courses.map((c, i) => (
                        <tr key={`${c.name}-${i}`}>
                          <td className="px-3 py-1.5">{c.code ? `${c.code} · ` : ""}{c.name}</td>
                          <td className="px-2 py-1.5 text-right text-lead">{c.count}</td>
                          <td className="px-2 py-1.5 text-right text-emerald-700">{c.d}</td>
                          <td className="px-2 py-1.5 text-right text-red-700">{c.y}</td>
                          <td className="px-2 py-1.5 text-right text-lead">{c.b}</td>
                          <td className="px-3 py-1.5 text-right font-bold">{c.score === null ? "İptal" : fmtNet(c.score)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
            <p className="text-[10px] text-lead">Ders puanı o dersin geçerli soruları üzerinden 100&apos;lük olarak hesaplanır.</p>
          </div>
        </Section>
      )}

      {(r.exams.length > 0 || r.periodExams.length === 0) && <Section title="Deneme sınavları">
        {r.exams.length === 0 ? (
          <Muted>Bu dönemde girilen deneme yok.</Muted>
        ) : (
          <div className="space-y-4">
            {r.exams.map((e) => (
              <div key={e.id} className="overflow-hidden rounded-lg ring-1 ring-rule">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-paper px-3 py-2">
                  <div>
                    <b>{e.name}</b>
                    <span className="ml-2 text-xs text-lead">{e.individual ? "Özel deneme" : EXAM_TYPES[e.type]?.label ?? e.type} · {fmtDate(e.date)}</span>
                  </div>
                  <div className="text-xs">
                    Net <b className="text-base text-brand-700">{fmtNet(e.totalNet)}</b>
                    <span className="text-lead"> / {e.maxNet}</span>
                    <span className="ml-3">Tahmini puan <b>{fmtNet(e.score)}</b></span>
                    {!e.individual && <span className="ml-3 text-lead">{e.classAvg === null ? "Sınıf ortalaması yok" : `Sınıf ort. ${fmtNet(e.classAvg)}`}</span>}
                    {e.rank !== null && <span className="ml-3 font-semibold">Sınıf sırası {e.rank}/{e.peers}</span>}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="text-lead">
                      <tr>
                        <th className="px-3 py-1.5 text-left font-medium">Ders</th>
                        <th className="px-2 py-1.5 text-right font-medium">D</th>
                        <th className="px-2 py-1.5 text-right font-medium">Y</th>
                        <th className="px-2 py-1.5 text-right font-medium">B</th>
                        <th className="px-2 py-1.5 text-right font-medium">Net</th>
                        {!e.individual && <th className="px-2 py-1.5 text-right font-medium">Sınıf ort.</th>}
                        <th className="w-1/3 px-3 py-1.5" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule/70">
                      {e.sections.map((s) => (
                        <tr key={s.name}>
                          <td className="px-3 py-1.5">{s.name}</td>
                          <td className="px-2 py-1.5 text-right text-emerald-700">{s.d}</td>
                          <td className="px-2 py-1.5 text-right text-red-700">{s.y}</td>
                          <td className="px-2 py-1.5 text-right text-lead">{s.b}</td>
                          <td className="px-2 py-1.5 text-right font-bold">{fmtNet(s.net)}</td>
                          {!e.individual && <td className="px-2 py-1.5 text-right text-lead">{s.classAvg === null ? "—" : fmtNet(s.classAvg)}</td>}
                          <td className="px-3 py-1.5">
                            <div className="relative h-2 rounded bg-mist">
                              <div className={`h-full rounded ${s.classAvg === null || s.net >= s.classAvg ? "bg-emerald-500" : "bg-amber-400"}`} style={{ width: `${Math.max(0, (s.net / s.count) * 100)}%` }} />
                              {s.classAvg !== null && <div className="absolute top-[-2px] h-3 w-0.5 bg-slate-700" style={{ left: `${Math.max(0, (s.classAvg / s.count) * 100)}%` }} title="Sınıf ortalaması" />}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
            <p className="text-[10px] text-lead">Çubuk: dersteki net / soru sayısı · siyah çizgi: sınıf ortalaması · yeşil: ortalamanın üstü</p>
          </div>
        )}
      </Section>}

      {r.assessments.length > 0 && (
        <Section title="Sözlü ve yazılı">
          <ul className="divide-y divide-rule/70 rounded-lg ring-1 ring-rule">
            {r.assessments.map((a) => (
              <li key={a.id} className="flex items-baseline gap-3 px-3 py-1.5 text-xs">
                <span className="w-14 shrink-0 text-lead">{fmtDay(a.date, { day: "numeric", month: "short" })}</span>
                <span className="min-w-0 flex-1">
                  <b>{a.course}</b> · {ASSESSMENT_TYPES[a.type]?.short ?? a.type}: {a.title}
                  {a.note && <span className="text-lead"> · {a.note}</span>}
                </span>
                <span className={`shrink-0 font-bold ${a.absent ? "text-lead" : percentTone(a.percent)}`}>{a.absent ? "Gelmedi" : fmtPercent(a.percent)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {r.topics.length > 0 && (
        <Section title="Sınıfta işlenen konular">
          <div className="divide-y divide-rule/70 rounded-lg ring-1 ring-rule">
            {r.topics.map((t) => (
              <div key={t.subject} className="px-3 py-2 text-xs">
                <b>{t.subject}</b>
                {t.done.length > 0 && (
                  <ul className="mt-1 space-y-1">
                    {t.done.map((d, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="w-14 shrink-0 text-lead">{fmtDay(d.date, { day: "numeric", month: "short" })}</span>
                        <span>
                          {d.topic}
                          {d.outcome && <span className="block text-lead">{d.outcome}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {t.next.length > 0 && (
                  <p className="mt-1 text-lead">
                    <span className="font-semibold text-graphite">Sıradaki:</span> {t.next.map((n) => n.topic).join("; ")}
                  </p>
                )}
              </div>
            ))}
          </div>
          <p className="mt-1 text-[10px] text-lead">Sınıfın yıllık plandaki ilerlemesidir; öğrencinin bireysel durumunu göstermez.</p>
        </Section>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Section title="Ödevler">
          {r.homework.list.length === 0 ? (
            <Muted>Bu dönemde ödev yok.</Muted>
          ) : (
            <ul className="divide-y divide-rule/70 text-xs">
              {r.homework.list.map((h) => (
                <li key={h.id} className="flex items-start justify-between gap-2 py-1.5">
                  <span>
                    <b className="font-medium">{h.title}</b>
                    <span className="block text-lead">{h.kind === "MEMORIZATION" && "Ezber · "}{h.kind === "PERFORMANCE_TASK" && "Performans görevi · "}{h.subject && `${h.subject} · `}teslim {fmtDate(h.due)}{h.note && ` · ${h.note}`}</span>
                  </span>
                  <span className={`badge shrink-0 ${statusesFor(h.kind)[h.status]?.cls}`}>{statusesFor(h.kind)[h.status]?.label}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Devamsızlık">
          {r.attendance.total === 0 ? (
            <Muted>Bu dönemde yoklama kaydı yok.</Muted>
          ) : r.attendance.list.length === 0 ? (
            <p className="text-xs text-emerald-700">{r.attendance.total} dersin tamamına zamanında katıldı. </p>
          ) : (
            <ul className="divide-y divide-rule/70 text-xs">
              {r.attendance.list.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-2 py-1.5">
                  <span>
                    <b className="font-medium">{fmtDate(a.date)}</b> · {a.time}
                    <span className="block text-lead">{a.subject} · {a.teacher}</span>
                  </span>
                  <span className={`badge shrink-0 ${ATTENDANCE[a.status]?.cls}`}>{ATTENDANCE[a.status]?.label}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <footer className="mt-6 border-t border-rule pt-3 text-[10px] text-lead">
        Bu karne {r.institution} tarafından paylaşılmıştır. Sorularınız için kurumla iletişime geçebilirsiniz.
      </footer>
    </article>
  );
}

const UPCOMING: Record<string, { label: string; cls: string }> = {
  HOLIDAY: { label: "Tatil", cls: "bg-red-50 text-red-700" },
  EXAM: { label: "Sınav", cls: "bg-indigo-50 text-indigo-700" },
  OFFICIAL_EXAM: { label: "Resmî sınav", cls: "bg-fuchsia-50 text-fuchsia-800" },
  DENEME: { label: "Deneme", cls: "bg-violet-50 text-violet-700" },
  MEETING: { label: "Toplantı", cls: "bg-sky-50 text-sky-700" },
  EVENT: { label: "Etkinlik", cls: "bg-emerald-50 text-emerald-700" },
  ODEV: { label: "Ödev teslimi", cls: "bg-amber-50 text-amber-800" },
  EZBER: { label: "Ezber teslimi", cls: "bg-teal-50 text-teal-800" },
  PERFORMANS: { label: "Performans görevi", cls: "bg-orange-50 text-orange-800" },
  SCHOOL_EXAM: { label: "Okul yazılısı", cls: "bg-rose-50 text-rose-800" },
  OTHER: { label: "Duyuru", cls: "bg-mist text-graphite/90" },
};

const STATUS_CLS = {
  notReady: "bg-red-50 text-red-800 ring-red-200",
  borderline: "bg-amber-50 text-amber-900 ring-amber-200",
  ready: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  untested: "bg-mist text-graphite ring-rule",
} as const;

/** Örgün lise ve ortaokul: okul notları (dönem puanları, yıl sonu ortalaması), okul devamsızlığı ve kalma/sorumluluk riski. */
function SchoolRecords({ s }: { s: NonNullable<ParentReport["school"]> }) {
  const total = s.absence.excused + s.absence.unexcused;
  const day = (n: number) => n.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
  return (
    <Section title="Okul notları ve devamsızlığı">
      <div className="space-y-3 rounded-lg p-3 ring-1 ring-rule">
        {s.risk !== "none" && (
          <p className={`rounded px-2 py-1 text-xs font-semibold ring-1 ${s.risk === "repeat" ? "bg-red-50 text-red-800 ring-red-200" : "bg-amber-50 text-amber-800 ring-amber-200"}`}>
            {SCHOOL_RISK[s.risk]}: {s.weak.join(", ")} {s.weak.length > 1 ? "derslerinde" : "dersinde"} yıl sonu ortalaması {SCHOOL_PASS_SCORE}’nin altında.
          </p>
        )}
        {s.subjects.length > 0 && (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-rule text-left text-lead">
                <th className="py-1 font-medium">Ders</th>
                {s.terms.map((t) => <th key={t} className="py-1 text-right font-medium">{t}</th>)}
                <th className="py-1 text-right font-medium">Ortalama</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70">
              {s.subjects.map((x) => (
                <tr key={x.name}>
                  <td className="py-1">{x.name}</td>
                  {x.terms.map((v, i) => <td key={s.terms[i]} className="py-1 text-right tabular-nums">{formatSchoolScore(v)}</td>)}
                  <td className={`py-1 text-right font-semibold tabular-nums ${x.year !== null && x.year < SCHOOL_PASS_SCORE ? "text-red-700" : ""}`}>{formatSchoolScore(x.year)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="text-xs">
          Okul devamsızlığı (bu eğitim yılı): <b>{day(s.absence.unexcused)}</b> gün özürsüz, toplam <b>{day(total)}</b> gün
          <span className="text-lead"> (sınır özürsüz {s.limits.unexcused}, toplam {s.limits.total} gün)</span>
          {s.absence.status !== "ok" && <b className={s.absence.status === "over" ? "text-red-700" : "text-amber-800"}> · {ABSENCE_STATUS[s.absence.status]}</b>}
        </p>
      </div>
    </Section>
  );
}

/** Açık lise: bu dönemki derslerde sınava hazırlık, resmî sınava kalan gün, resmî sonuçlar ve kredi özeti. */
function Preparation({ p }: { p: NonNullable<ParentReport["preparation"]> }) {
  const weak = p.courses.filter((c) => c.status === "notReady" || c.status === "borderline");
  const ready = p.courses.filter((c) => c.status === "ready").length;
  const tested = p.courses.some((c) => c.status !== "untested");
  const results = p.courses.filter((c) => c.official !== undefined);
  return (
    <Section title="Sınava hazırlık">
      <div className="space-y-3 rounded-lg p-3 ring-1 ring-rule">
        {p.exam && (
          <p className="text-xs">
            <b>{p.exam.title}</b>: {fmtDay(p.exam.startDate, { day: "numeric", month: "long", weekday: "long" })}
            {" · "}<b>{p.exam.days === 0 ? "bugün" : p.exam.days === 1 ? "yarın" : `${p.exam.days} gün kaldı`}</b>
          </p>
        )}
        {tested ? (
          <p className="text-xs text-lead">
            Bu dönemki {p.courses.length} dersten <b className="text-emerald-700">{ready}</b> derste son dönem denemesine göre sınava hazır.
          </p>
        ) : <p className="text-xs text-lead">Bu dönemki {p.courses.length} dersin hiçbirinden henüz dönem denemesine girmedi.</p>}
        {!tested ? null : weak.length > 0 ? (
          <div>
            <h3 className="mb-1 text-xs font-semibold">Hazır olmadığı dersler</h3>
            <ul className="flex flex-wrap gap-1">
              {weak.map((c) => (
                <li key={c.code + c.name} className={`rounded px-1.5 py-0.5 text-[11px] ring-1 ${STATUS_CLS[c.status]}`}>
                  {c.name} · {c.score === null ? "—" : fmtNet(c.score)} <span className="opacity-75">({READINESS_LABELS[c.status]})</span>
                </li>
              ))}
            </ul>
          </div>
        ) : <p className="text-xs text-emerald-700">Denemeye girdiği bütün derslerde hazır görünüyor.</p>}
        {results.length > 0 && (
          <div>
            <h3 className="mb-1 text-xs font-semibold">Resmî sınav sonuçları</h3>
            <ul className="grid gap-x-4 gap-y-0.5 text-xs sm:grid-cols-2">
              {results.map((c) => {
                const outcome = officialOutcome(c.official);
                return (
                  <li key={c.code + c.name} className="flex justify-between gap-2">
                    <span>{c.name}</span>
                    <span className={outcome === "passed" ? "font-semibold text-emerald-700" : outcome === "failed" ? "font-semibold text-red-700" : "text-lead"}>
                      {formatOfficialScore(c.official)}{typeof c.official === "number" && ` · ${OFFICIAL_OUTCOME_LABELS[outcome]}`}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {p.credit && p.credit.prior !== null && (
          <p className="text-xs">
            Kredi: <b>{p.credit.total}</b> / {p.credit.required} · mezuniyete <b>{p.credit.remaining}</b> kredi kaldı
            {p.credit.inProgressCredit > 0 && <span className="text-lead"> (bu dönem {p.credit.inProgressCredit} kredilik ders alıyor)</span>}.
            {p.credit.suggested.length > 0 && (
              <span className="block text-lead">Sonraki dönem tekrar alınması önerilen dersler: {p.credit.suggested.map((c) => c.name).join(", ")}.</span>
            )}
          </p>
        )}
      </div>
    </Section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 text-xs font-bold text-lead">{title}</h2>
      {children}
    </section>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-lead">{children}</p>;
}

const TONES = {
  brand: "bg-paper text-graphite",
  good: "bg-emerald-50 text-emerald-700",
  warn: "bg-amber-50 text-amber-700",
  bad: "bg-red-50 text-red-700",
};

function Box({ label, value, hint, tone }: { label: string; value: string; hint: string; tone: keyof typeof TONES }) {
  return (
    <div className={`rounded-lg px-1 py-2 ${TONES[tone]}`}>
      <div className="text-xl font-extrabold sm:text-2xl">{value}</div>
      <div className="text-[10px] font-semibold">{label}</div>
      <div className="mt-0.5 text-[10px] opacity-80">{hint}</div>
    </div>
  );
}
