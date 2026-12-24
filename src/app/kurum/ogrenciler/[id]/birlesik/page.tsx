import Link from "next/link";
import { notFound } from "next/navigation";
import { findStudent } from "@/modules/enrollment/server";
import { institutionName, requireOwner } from "@/modules/identity/server";
import { classStandings, studentResults } from "@/modules/exams/server";
import { comparableExams, EXAM_TYPES, fmtDate, fmtNet, isReportedExam, parseSections, questionRange, round2, sectionColumns, statsByColumn, totalQuestions } from "@/modules/exams";
import { combinedTopics, topicStatKey } from "@/modules/exams";
import { PageHeader } from "@/shared/ui/kurum";
import PrintButton from "@/shared/ui/PrintButton";

export const dynamic = "force-dynamic";

const avg = (a: number[]) => (a.length ? round2(a.reduce((s, x) => s + x, 0) / a.length) : 0);

/** Öğrenci birleştirilmiş karnesi: bir sınav türündeki tüm denemeler, ortalamalar, gelişim ve konu eksikleri. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ type?: string }> }) {
  const ownerId = await requireOwner();
  const { id } = await params;
  const { type: askedType } = await searchParams;
  const st = await findStudent(ownerId, id);
  if (!st) notFound();
  const [studentExams, institution] = await Promise.all([studentResults(ownerId, st.id), institutionName(ownerId)]);
  const allResults = studentExams.filter((result) => isReportedExam(result.exam));
  const types = [...new Set(allResults.map((r) => r.exam.type))];
  const type = askedType && types.includes(askedType) ? askedType : types[0];
  const results = allResults.filter((r) => r.exam.type === type);

  const header = (
    <PageHeader
      title="Birleştirilmiş karne"
      back={{ href: `/kurum/ogrenciler/${st.id}`, label: `${st.firstName} ${st.lastName}` }}
      actions={
        <>
          {types.map((t) => (
            <Link key={t} href={`?type=${t}`} className={t === type ? "btn-primary" : "btn-secondary"}>{EXAM_TYPES[t]?.label ?? t}</Link>
          ))}
          <PrintButton label="Yazdır" />
        </>
      }
    />
  );
  if (!type) return <>{header}<div className="card p-8 text-center text-sm text-lead">Öğrencinin deneme sonucu yok.</div></>;

  // Bölüm sütunları: derse göre (bölüm anahtarı, GLOSSARY.md); deneme bölümleri farklı olabilir
  const columns = sectionColumns(results.map((r) => parseSections(r.exam.sections)));
  const secNames = columns.map((c) => c.name);

  // Her deneme için sınıf ortalaması ve sınıf sırası
  const standings = await classStandings(ownerId, st.id, results);
  const rows = results.map((r) => {
    const stats = statsByColumn(columns, parseSections(r.exam.sections), r.stats);
    const standing = standings.get(r.examId);
    // classStandings her sonuç için bir kayıt döndürür.
    if (!standing) throw new Error(`Sınıf sıralaması bulunamadı: ${r.examId}`);
    return {
      r,
      nets: stats.map((s) => (s ? s.net : null)),
      ...standing,
    };
  });
  const topics = combinedTopics(results).sort((a, b) => a.rate - b.rate);
  const weak = topics.filter((t) => t.rate < 50);
  const strong = [...topics].reverse().filter((t) => t.rate >= 75).slice(0, 6);
  const questionsOf = (r: (typeof results)[number]) => totalQuestions(parseSections(r.exam.sections));
  const maxTotal = Math.max(...results.map(questionsOf));
  // Ortalama ve gelişim yalnız soru sayısı benzer denemelerden; 24 soruluk deneme 90 soruluğun ortalamasını bozmaz
  const compared = comparableExams(rows, (x) => ({ type, questions: questionsOf(x.r) }));
  const lengthLabel = compared.length < rows.length ? `${questionRange(compared.map((x) => questionsOf(x.r)))} soruluk ${compared.length} deneme` : "";

  return (
    <>
      {header}
      <article className="karne mx-auto max-w-[210mm] bg-surface p-8 text-sm shadow-sm ring-1 ring-rule print:p-6 print:shadow-none print:ring-0">
        <header className="flex items-start justify-between border-b-4 border-brand-600 pb-3">
          <div>
            <div className="text-xs font-bold tracking-widest text-brand-600">{institution} · Birleştirilmiş Karne</div>
            <h1 className="text-xl font-extrabold">{st.firstName} {st.lastName}</h1>
            <div className="text-xs text-lead">
              No: {st.studentNo} · Sınıf: {st.classroom?.name ?? "—"} · {EXAM_TYPES[type]?.label ?? type} · {results.length} deneme
            </div>
          </div>
          <div className="text-right text-xs">
            <div className="text-lead">Ortalama net / tahmini puan{lengthLabel && ` (${lengthLabel})`}</div>
            <div className="text-2xl font-extrabold text-brand-700">{fmtNet(avg(compared.map((x) => x.r.totalNet)))}</div>
            <div className="font-semibold">{fmtNet(avg(compared.map((x) => x.r.score)))} puan</div>
          </div>
        </header>

        <h2 className="mt-5 mb-1 text-xs font-bold text-lead">Denemeler</h2>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-graphite text-surface">
              <th className="px-2 py-1.5 text-left">Deneme</th>
              {secNames.map((n) => (
                <th key={n} className="px-2 py-1.5 text-right">{n}</th>
              ))}
              <th className="px-2 py-1.5 text-right">Net</th>
              <th className="px-2 py-1.5 text-right">Puan</th>
              <th className="px-2 py-1.5 text-right">Sınıf ort.</th>
              <th className="px-2 py-1.5 text-right">Sınıf sırası</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.r.id} className="border-b border-rule odd:bg-paper">
                <td className="px-2 py-1.5">
                  <b>{x.r.exam.name}</b>
                  <div className="text-[10px] text-lead">{fmtDate(x.r.exam.date)}</div>
                </td>
                {x.nets.map((n, j) => (
                  <td key={j} className="px-2 py-1.5 text-right tabular-nums">{n === null ? "—" : fmtNet(n)}</td>
                ))}
                <td className="px-2 py-1.5 text-right font-bold tabular-nums">{fmtNet(x.r.totalNet)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{fmtNet(x.r.score)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums text-lead">{x.classAvg === null ? "—" : fmtNet(x.classAvg)}</td>
                <td className="px-2 py-1.5 text-right">{x.rank === null ? "—" : `${x.rank}/${x.peers}`}</td>
              </tr>
            ))}
            <tr className="bg-mist font-bold">
              <td className="px-2 py-1.5">Ortalama{lengthLabel && ` (${lengthLabel})`}</td>
              {secNames.map((_, j) => (
                <td key={j} className="px-2 py-1.5 text-right tabular-nums">
                  {compared.some((x) => x.nets[j] !== null) ? fmtNet(avg(compared.flatMap((x) => x.nets[j] ?? []))) : "—"}
                </td>
              ))}
              <td className="px-2 py-1.5 text-right tabular-nums">{fmtNet(avg(compared.map((x) => x.r.totalNet)))}</td>
              <td className="px-2 py-1.5 text-right tabular-nums">{fmtNet(avg(compared.map((x) => x.r.score)))}</td>
              <td className="px-2 py-1.5 text-right tabular-nums">{compared.some((x) => x.classAvg !== null) ? fmtNet(avg(compared.flatMap((x) => x.classAvg ?? []))) : "—"}</td>
              <td />
            </tr>
          </tbody>
        </table>

        {compared.length >= 2 && (
          <>
            <h2 className="mt-5 mb-2 text-xs font-bold text-lead">Net gelişimi{lengthLabel && ` (${lengthLabel})`}</h2>
            <Trend values={compared.map((x) => x.r.totalNet)} classAvg={compared.map((x) => x.classAvg)} labels={compared.map((x) => x.r.exam.name)} max={maxTotal} />
          </>
        )}

        {topics.length > 0 && (
          <>
            <h2 className="mt-5 mb-1 text-xs font-bold text-lead">Konu analizi (tüm denemeler)</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg bg-red-50 p-3">
                <div className="text-xs font-bold text-red-800">Eksik konular (%50 altı)</div>
                {weak.length === 0 ? (
                  <p className="mt-1 text-xs text-lead">Belirgin eksik konu yok.</p>
                ) : (
                  <ul className="mt-1 space-y-0.5 text-xs">
                    {weak.slice(0, 12).map((t) => (
                      <li key={topicStatKey(t)} className="flex justify-between gap-2">
                        <span>{t.topic || "Kazanım"} <span className="text-lead">· {t.section}</span></span>
                        <b className="text-red-700">%{t.rate}</b>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rounded-lg bg-emerald-50 p-3">
                <div className="text-xs font-bold text-emerald-800">Güçlü konular (%75 ve üstü)</div>
                {strong.length === 0 ? (
                  <p className="mt-1 text-xs text-lead">Henüz %75 üstü konu yok.</p>
                ) : (
                  <ul className="mt-1 space-y-0.5 text-xs">
                    {strong.map((t) => (
                      <li key={topicStatKey(t)} className="flex justify-between gap-2">
                        <span>{t.topic || "Kazanım"} <span className="text-lead">· {t.section}</span></span>
                        <b className="text-emerald-700">%{t.rate}</b>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}
        <p className="mt-6 border-t border-rule pt-2 text-[10px] text-lead">Puanlar tahminidir; resmi sınav puanı değildir.</p>
      </article>
    </>
  );
}

function Trend({ values, classAvg, labels, max }: { values: number[]; classAvg: (number | null)[]; labels: string[]; max: number }) {
  const w = 600;
  const h = 150;
  const pad = 28;
  const x = (i: number) => pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2);
  const y = (v: number) => h - pad - (Math.max(0, v) / max) * (h - pad * 2);
  const line = (arr: number[]) => arr.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full">
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={pad} x2={w - pad} y1={y(max * f)} y2={y(max * f)} className="stroke-rule" />
          <text x={4} y={y(max * f) + 3} fontSize={9} className="fill-lead">{Math.round(max * f)}</text>
        </g>
      ))}
      {classAvg.every((value): value is number => value !== null) && <polyline points={line(classAvg)} fill="none" stroke="#94a3b8" strokeWidth={2} strokeDasharray="4 3" />}
      <polyline points={line(values)} fill="none" stroke="#1f63dc" strokeWidth={2.5} />
      {values.map((v, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(v)} r={3.5} fill="#1f63dc" />
          <text x={x(i)} y={y(v) - 7} fontSize={9} textAnchor="middle" className="fill-graphite">{v.toFixed(1)}</text>
          <text x={x(i)} y={h - 8} fontSize={8} textAnchor="middle" className="fill-lead">{labels[i].slice(0, 18)}</text>
        </g>
      ))}
      <g fontSize={9}>
        <line x1={w - 170} x2={w - 155} y1={10} y2={10} stroke="#1f63dc" strokeWidth={2.5} />
        <text x={w - 150} y={13} className="fill-graphite">Öğrenci</text>
        <line x1={w - 100} x2={w - 85} y1={10} y2={10} stroke="#94a3b8" strokeWidth={2} strokeDasharray="4 3" />
        <text x={w - 80} y={13} className="fill-graphite">Sınıf ort.</text>
      </g>
    </svg>
  );
}
