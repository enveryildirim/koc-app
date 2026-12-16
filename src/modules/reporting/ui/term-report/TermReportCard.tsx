import { fmtDay } from "@/shared/date";
import { MEMORIZATION_STATUS } from "@/modules/homework";
import { CONDUCT, type Conduct } from "../../term-report";
import type { TermReport } from "../../internal/term-report";

type Student = TermReport["students"][number];
type Scores = Student["oral"];

const fmtScore = (n: number | null) => (n === null ? "—" : n.toLocaleString("tr-TR", { maximumFractionDigits: 1 }));
const dayMonth = (d: string) => fmtDay(d, { day: "numeric", month: "long", year: "numeric" });

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid">
      <h3 className="mb-1.5 border-b border-rule pb-1 text-xs font-bold tracking-wider text-brand-600 uppercase">{title}</h3>
      {children}
    </section>
  );
}

function ScoreTable({ scores, empty }: { scores: Scores; empty: string }) {
  if (!scores.courses.length) return <p className="text-xs text-lead">{empty}</p>;
  return (
    <table className="w-full text-xs">
      <tbody className="divide-y divide-rule/70">
        {scores.courses.map((c) => (
          <tr key={c.name}>
            <td className="py-1">{c.name}</td>
            <td className="py-1 text-right text-lead">{c.count} kez</td>
            <td className="w-14 py-1 text-right font-semibold tabular-nums">{fmtScore(c.average)}</td>
          </tr>
        ))}
        {scores.courses.length > 1 && (
          <tr>
            <td className="py-1 font-semibold" colSpan={2}>Ortalama</td>
            <td className="py-1 text-right font-bold tabular-nums">{fmtScore(scores.average)}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

/**
 * Bir öğrencinin devre karnesi (A4, yazdırılabilir): devam, şifâhî ve tahriri ortalamaları, ezber, adab ve hoca görüşü.
 * Puanlar 100 üzerindendir.
 */
export default function TermReportCard({ report, student: s }: { report: Pick<TermReport, "institution" | "term" | "classroom">; student: Student }) {
  const a = s.attendance;
  const m = s.memorization;
  return (
    <article className="karne mx-auto max-w-[210mm] space-y-4 bg-surface p-6 text-sm shadow-sm ring-1 ring-rule sm:p-8 print:p-[12mm] print:shadow-none print:ring-0">
      <header className="border-b-4 border-brand-600 pb-3">
        <div className="text-xs font-bold tracking-widest text-brand-600">{report.institution} · Devre Karnesi</div>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
          <h2 className="font-display text-2xl font-bold">{s.name}</h2>
          <div className="text-right text-xs text-lead">
            <div>No {s.studentNo} · {report.classroom.name}</div>
            <div>{report.term.name}: {dayMonth(report.term.startsOn)} – {dayMonth(report.term.endsOn)}</div>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-md bg-paper px-2 py-2 ring-1 ring-rule">
          <div className="text-xl font-bold tabular-nums">{a.rate === null ? "—" : `%${a.rate}`}</div>
          <div className="text-[11px] text-lead">Devam</div>
        </div>
        <div className="rounded-md bg-paper px-2 py-2 ring-1 ring-rule">
          <div className="text-xl font-bold tabular-nums">{fmtScore(s.oral.average)}</div>
          <div className="text-[11px] text-lead">Şifâhî ortalaması</div>
        </div>
        <div className="rounded-md bg-paper px-2 py-2 ring-1 ring-rule">
          <div className="text-xl font-bold tabular-nums">{m.rate === null ? "—" : `%${m.rate}`}</div>
          <div className="text-[11px] text-lead">Ezber</div>
        </div>
      </div>

      <Section title="Devam">
        {a.total === 0 ? (
          <p className="text-xs text-lead">Bu devrede yoklama kaydı yok.</p>
        ) : (
          <p className="text-xs">
            {a.total} ders saati: geldi <b>{a.counts.PRESENT}</b>, geç kaldı <b>{a.counts.LATE}</b>, gelmedi <b>{a.counts.ABSENT}</b>, izinli <b>{a.counts.EXCUSED}</b>
          </p>
        )}
      </Section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2">
        <Section title="Şifâhî (sözlü)">
          <ScoreTable scores={s.oral} empty="Bu devrede şifâhî imtihan yok." />
        </Section>
        <Section title="Tahriri (yazılı)">
          <ScoreTable scores={s.written} empty="Bu devrede tahriri imtihan yok." />
        </Section>
      </div>

      <Section title="Ezber">
        {m.total === 0 ? (
          <p className="text-xs text-lead">Bu devrede ezber parçası yok.</p>
        ) : (
          <>
            <p className="mb-1.5 text-xs">
              {m.total} parça: verdi <b>{m.done}</b>, eksik <b>{m.partial}</b>, veremedi <b>{m.notDone}</b>
              {m.total - m.done - m.partial - m.notDone > 0 && <>, dinlenmedi <b>{m.total - m.done - m.partial - m.notDone}</b></>}
              {m.debts > 0 && <span className="font-semibold text-red-700"> · {m.debts} parça gecikmiş</span>}
            </p>
            <ul className="flex flex-wrap gap-1">
              {m.parts.map((p, i) => (
                <li key={i} className={`rounded px-1.5 py-0.5 text-[11px] ${MEMORIZATION_STATUS[p.status]?.cls ?? ""}`}>
                  {p.title} · {MEMORIZATION_STATUS[p.status]?.label}
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>

      <Section title="Adab">
        <p className="text-sm font-semibold">{s.conduct ? CONDUCT[s.conduct as Conduct] : <span className="font-normal text-lead">Girilmedi</span>}</p>
      </Section>

      <Section title="Hoca görüşü">
        <p className="min-h-12 text-sm whitespace-pre-line">{s.comment || <span className="text-lead">—</span>}</p>
      </Section>

      <footer className="grid grid-cols-2 gap-8 pt-6 text-center text-xs text-lead">
        <div className="border-t border-rule pt-1">Etüt mesulü</div>
        <div className="border-t border-rule pt-1">Veli</div>
      </footer>
    </article>
  );
}
