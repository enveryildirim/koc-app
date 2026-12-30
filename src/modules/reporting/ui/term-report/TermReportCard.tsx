import { fmtDay } from "@/shared/date";
import { formatOfficialScore, formatSchoolScore, OFFICIAL_OUTCOME_LABELS, officialOutcome, SCHOOL_PASS_SCORE } from "@/modules/enrollment";
import { fmtNet } from "@/modules/exams";
import { MEMORIZATION_STATUS } from "@/modules/homework";
import { READINESS_LABELS } from "../../readiness";
import {
  CONDUCT,
  RATING_TONES,
  REPORT_ACCENTS,
  type Conduct,
  type ReportBlockKey,
} from "../../term-report";
import type { TermReport } from "../../internal/term-report";

type Student = TermReport["students"][number];

const fmtScore = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : n.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
const dayMonth = (d: string) => fmtDay(d, { day: "numeric", month: "long", year: "numeric" });
const shortDate = (d: string) => fmtDay(d, { day: "numeric", month: "short" });

function Section({
  title,
  theme,
  children,
}: {
  title: string;
  theme: "modern" | "classic" | "minimal";
  children: React.ReactNode;
}) {
  const headingCls =
    theme === "minimal"
      ? "mb-1.5 border-b border-slate-400 pb-0.5 text-[11px] font-bold tracking-wider text-slate-900 uppercase"
      : theme === "classic"
        ? "mb-2 border-b-2 pb-1 text-[11px] font-bold tracking-[0.12em] uppercase"
        : "mb-2 flex items-center gap-2 text-[11px] font-bold tracking-[0.08em] uppercase";
  return (
    <section className="break-inside-avoid">
      <h3
        className={headingCls}
        style={theme === "minimal" ? undefined : { color: "var(--karne-accent)", borderColor: theme === "classic" ? "var(--karne-accent)" : undefined }}
      >
        {theme === "modern" && (
          <span className="inline-block h-3 w-1 rounded-full" style={{ backgroundColor: "var(--karne-accent)" }} aria-hidden />
        )}
        <span>{title}</span>
      </h3>
      {children}
    </section>
  );
}

/**
 * Bir öğrencinin dönem / devre karnesi (A4, baskı ve canlı önizleme).
 * Kök kapsayıcıda break-inside: avoid yoktur; böylece uzun görüşlü karneler sayfayı kesmeden akar.
 * Her bölüm (section) kendi içinde bölünmez.
 */
export default function TermReportCard({
  report,
  student: s,
  defaultTitle = "Dönem Karnesi",
  preview = false,
}: {
  report: Pick<
    TermReport,
    "institution" | "term" | "classroom" | "design" | "form" | "selection" | "capabilities" | "institutionAverages"
  >;
  student: Student;
  defaultTitle?: string;
  preview?: boolean;
}) {
  const { design, form, selection, capabilities: caps } = report;
  const theme = design.theme;
  const palette = REPORT_ACCENTS[design.accent];
  const isMinimal = theme === "minimal";
  const accentColor = isMinimal ? "#1e293b" : palette.main;
  const softColor = isMinimal ? "#f8fafc" : palette.soft;
  const borderColor = isMinimal ? "#cbd5e1" : palette.border;
  const accentText = isMinimal ? "#0f172a" : palette.text;

  const titleText = design.title.trim() || defaultTitle;
  const subtitleText = design.subtitle.trim() || `${report.term.name} · ${dayMonth(report.term.startsOn)} – ${dayMonth(report.term.endsOn)}`;
  const logoSrc = design.logoKey ? `/api/org/term-reports/logo/${design.logoKey}` : "";

  // Dönemlik içerik süzgeçleri
  const examFilter = selection.examIds === null ? null : new Set(selection.examIds);
  const exams = examFilter === null ? s.exams : s.exams.filter((e) => examFilter.has(e.examId));

  const titleFilter = selection.assessmentTitles === null ? null : new Set(selection.assessmentTitles.map((t) => t.trim()));
  const writtenItems = titleFilter === null ? s.writtenItems : s.writtenItems.filter((w) => titleFilter.has(w.title.trim()));

  const commentFilter = selection.commentKeys === null ? null : new Set(selection.commentKeys);
  const comments = commentFilter === null ? s.comments : s.comments.filter((c) => commentFilter.has(c.sourceKey));

  const hasRatings = form.criteria.some((c) => c.id in s.ratings);
  const lastExam = exams[exams.length - 1];
  const a = s.attendance;
  const m = s.memorization;
  const hw = s.homework;

  const summaryItems: { label: string; value: string; hint?: string }[] = [];
  if (caps.attendance && a.total > 0) summaryItems.push({ label: "Devam", value: a.rate === null ? "—" : `%${a.rate}`, hint: `${a.counts.ABSENT} gelmedi` });
  if (caps.commonExams && lastExam) summaryItems.push({ label: "Son Deneme", value: fmtNet(lastExam.net), hint: lastExam.successPct !== null ? `%${lastExam.successPct} başarı` : lastExam.name });
  if (caps.assessments && writtenItems.length > 0) {
    summaryItems.push({
      label: design.writtenMode === "individual" ? "Yazılı / Uyg. Ort." : "Tahriri Ort.",
      value: fmtScore(design.writtenMode === "individual" ? s.writtenSelectedAvg : s.written.average),
      hint: design.showInstitutionAvg && report.institutionAverages.overall !== null ? `Birim: ${fmtScore(report.institutionAverages.overall)}` : undefined,
    });
  } else if (caps.assessments && s.oral.average !== null) {
    summaryItems.push({ label: "Şifâhî Ort.", value: fmtScore(s.oral.average) });
  }
  if (caps.homework && hw.rate !== null) summaryItems.push({ label: "Ödev", value: `%${hw.rate}`, hint: `${hw.counts.DONE} yaptı` });
  if (caps.memorization && m.total > 0) summaryItems.push({ label: "Ezber", value: m.rate === null ? "—" : `%${m.rate}`, hint: `${m.done}/${m.total} parça` });

  const renderBlock = (key: ReportBlockKey) => {
    switch (key) {
      case "summary": {
        if (!summaryItems.length) return null;
        return (
          <div key={key} className="grid break-inside-avoid gap-2 text-center" style={{ gridTemplateColumns: `repeat(${Math.min(summaryItems.length, 4)}, minmax(0, 1fr))` }}>
            {summaryItems.map((it) => (
              <div
                key={it.label}
                className={`px-2 py-2 ${isMinimal ? "rounded border border-slate-300 bg-white" : theme === "classic" ? "border bg-white" : "rounded-lg border"}`}
                style={isMinimal ? undefined : { backgroundColor: theme === "modern" ? softColor : "#fff", borderColor }}
              >
                <div className="text-lg font-extrabold tabular-nums" style={{ color: isMinimal ? "#0f172a" : accentText }}>{it.value}</div>
                <div className="text-[10.5px] font-semibold text-slate-600">{it.label}</div>
                {it.hint && <div className="text-[10px] text-slate-500">{it.hint}</div>}
              </div>
            ))}
          </div>
        );
      }

      case "exams": {
        if (!caps.commonExams || !exams.length) return null;
        return (
          <Section key={key} title="Ortak Denemeler" theme={theme}>
            <div className="overflow-hidden rounded border" style={{ borderColor }}>
              <table className="w-full text-xs">
                <thead style={{ backgroundColor: softColor }}>
                  <tr className="text-left text-[11px] font-semibold text-slate-700">
                    <th className="px-2.5 py-1.5">Deneme</th>
                    <th className="px-2 py-1.5">Tarih</th>
                    <th className="px-2 py-1.5 text-right">D</th>
                    <th className="px-2 py-1.5 text-right">Y</th>
                    <th className="px-2 py-1.5 text-right">B</th>
                    <th className="px-2 py-1.5 text-right">Net</th>
                    <th className="px-2 py-1.5 text-right">Başarı</th>
                    <th className="px-2.5 py-1.5 text-right">Puan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {exams.map((e) => (
                    <tr key={e.examId}>
                      <td className="px-2.5 py-1.5 font-medium text-slate-900">{e.name}</td>
                      <td className="px-2 py-1.5 text-slate-500">{shortDate(e.date)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-emerald-700">{e.d}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-red-700">{e.y}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-slate-500">{e.b}</td>
                      <td className="px-2 py-1.5 text-right font-bold tabular-nums text-slate-900">{fmtNet(e.net)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-slate-700">{e.successPct === null ? "—" : `%${e.successPct}`}</td>
                      <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums text-slate-900">{fmtNet(e.score)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        );
      }

      case "aol": {
        if ((!caps.readiness && !caps.periodCourses) || !s.aol || !s.aol.courses.length) return null;
        return (
          <Section key={key} title="AÖL Dersleri ve Resmî Sonuçlar" theme={theme}>
            <div className="overflow-hidden rounded border" style={{ borderColor }}>
              <table className="w-full text-xs">
                <thead style={{ backgroundColor: softColor }}>
                  <tr className="text-left text-[11px] font-semibold text-slate-700">
                    <th className="px-2.5 py-1.5">Ders</th>
                    <th className="px-2 py-1.5 text-right">Deneme</th>
                    <th className="px-2 py-1.5 text-center">Hazırlık</th>
                    <th className="px-2.5 py-1.5 text-right">Resmî Sınav</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {s.aol.courses.map((c) => {
                    const outcome = c.official !== undefined ? officialOutcome(c.official) : null;
                    return (
                      <tr key={c.code + c.name}>
                        <td className="px-2.5 py-1 text-slate-900">
                          {c.code ? <span className="mr-1.5 text-slate-400">{c.code}</span> : null}
                          {c.name}
                        </td>
                        <td className="px-2 py-1 text-right tabular-nums text-slate-700">{c.score === null ? "—" : fmtNet(c.score)}</td>
                        <td className="px-2 py-1 text-center text-[11px] text-slate-600">{READINESS_LABELS[c.status]}</td>
                        <td className={`px-2.5 py-1 text-right tabular-nums ${outcome === "passed" ? "font-semibold text-emerald-700" : outcome === "failed" ? "font-semibold text-red-700" : "text-slate-500"}`}>
                          {c.official === undefined ? "—" : `${formatOfficialScore(c.official)}${typeof c.official === "number" && outcome ? ` · ${OFFICIAL_OUTCOME_LABELS[outcome]}` : ""}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {s.aol.credit && (
              <p className="mt-1.5 text-[11px] text-slate-600">
                Toplam kredi: <b className="text-slate-900">{s.aol.credit.total}</b> / {s.aol.credit.required} · Mezuniyete kalan: <b className="text-slate-900">{s.aol.credit.remaining}</b>
              </p>
            )}
          </Section>
        );
      }

      case "written": {
        if (!caps.assessments) return null;
        if (design.writtenMode === "course") {
          if (!s.written.courses.length) return null;
          return (
            <Section key={key} title="Yazılı / Tahriri Ortalamaları" theme={theme}>
              <table className="w-full text-xs">
                <tbody className="divide-y divide-slate-200">
                  {s.written.courses.map((c) => (
                    <tr key={c.name}>
                      <td className="py-1 text-slate-900">{c.name}</td>
                      <td className="py-1 text-right text-slate-500">{c.count} kez</td>
                      <td className="w-16 py-1 text-right font-semibold tabular-nums text-slate-900">{fmtScore(c.average)}</td>
                    </tr>
                  ))}
                  {s.written.courses.length > 1 && (
                    <tr style={{ backgroundColor: softColor }}>
                      <td className="px-1 py-1 font-bold text-slate-900" colSpan={2}>Genel Ortalama</td>
                      <td className="px-1 py-1 text-right font-bold tabular-nums text-slate-900">{fmtScore(s.written.average)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </Section>
          );
        }
        if (!writtenItems.length) return null;
        const showAvg = design.showInstitutionAvg;
        return (
          <Section key={key} title="Yazılı / Temrin / Uygulama Notları" theme={theme}>
            <div className="overflow-hidden rounded border" style={{ borderColor }}>
              <table className="w-full text-xs">
                <thead style={{ backgroundColor: softColor }}>
                  <tr className="text-left text-[11px] font-semibold text-slate-700">
                    <th className="px-2.5 py-1.5">Sınav</th>
                    <th className="px-2 py-1.5">Ders</th>
                    <th className="px-2 py-1.5 text-right">Not</th>
                    {showAvg && <th className="px-2.5 py-1.5 text-right">Birim Ort.</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {writtenItems.map((w) => (
                    <tr key={w.id}>
                      <td className="px-2.5 py-1 font-medium text-slate-900">
                        {w.title}
                        <span className="ml-1.5 text-[10px] font-normal text-slate-400">{shortDate(w.date)}</span>
                      </td>
                      <td className="px-2 py-1 text-slate-600">{w.course}</td>
                      <td className="px-2 py-1 text-right font-bold tabular-nums text-slate-900">
                        {w.absent ? <span className="font-normal text-slate-500">Girmedi</span> : fmtScore(w.percent)}
                      </td>
                      {showAvg && (
                        <td className="px-2.5 py-1 text-right tabular-nums text-slate-600">{fmtScore(w.institutionAvg)}</td>
                      )}
                    </tr>
                  ))}
                  {writtenItems.length > 1 && (
                    <tr className="font-bold" style={{ backgroundColor: softColor }}>
                      <td className="px-2.5 py-1.5 text-slate-900" colSpan={2}>Genel Ortalama</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-slate-900">{fmtScore(s.writtenSelectedAvg)}</td>
                      {showAvg && (
                        <td className="px-2.5 py-1.5 text-right tabular-nums text-slate-700">{fmtScore(report.institutionAverages.overall)}</td>
                      )}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Section>
        );
      }

      case "oral": {
        if (!caps.assessments || !s.oral.courses.length) return null;
        return (
          <Section key={key} title="Sözlü (Şifâhî) Değerlendirmeler" theme={theme}>
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-200">
                {s.oral.courses.map((c) => (
                  <tr key={c.name}>
                    <td className="py-1 text-slate-900">{c.name}</td>
                    <td className="py-1 text-right text-slate-500">{c.count} kez</td>
                    <td className="w-16 py-1 text-right font-semibold tabular-nums text-slate-900">{fmtScore(c.average)}</td>
                  </tr>
                ))}
                {s.oral.courses.length > 1 && (
                  <tr style={{ backgroundColor: softColor }}>
                    <td className="px-1 py-1 font-bold text-slate-900" colSpan={2}>Ortalama</td>
                    <td className="px-1 py-1 text-right font-bold tabular-nums text-slate-900">{fmtScore(s.oral.average)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </Section>
        );
      }

      case "school": {
        if (!caps.schoolRecords || !s.school || (!s.school.subjects.length && s.school.absence.excused + s.school.absence.unexcused === 0)) return null;
        const sc = s.school;
        const totalAbs = sc.absence.excused + sc.absence.unexcused;
        return (
          <Section key={key} title="Okul Notları ve Devamsızlığı" theme={theme}>
            {sc.subjects.length > 0 && (
              <div className="overflow-hidden rounded border" style={{ borderColor }}>
                <table className="w-full text-xs">
                  <thead style={{ backgroundColor: softColor }}>
                    <tr className="text-left text-[11px] font-semibold text-slate-700">
                      <th className="px-2.5 py-1">Ders</th>
                      {sc.terms.map((t) => <th key={t} className="px-2 py-1 text-right">{t}</th>)}
                      <th className="px-2.5 py-1 text-right">Ortalama</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {sc.subjects.map((x) => (
                      <tr key={x.name}>
                        <td className="px-2.5 py-1 text-slate-900">{x.name}</td>
                        {x.terms.map((v, i) => <td key={sc.terms[i]} className="px-2 py-1 text-right tabular-nums text-slate-700">{formatSchoolScore(v)}</td>)}
                        <td className={`px-2.5 py-1 text-right font-semibold tabular-nums ${x.year !== null && x.year < SCHOOL_PASS_SCORE ? "text-red-700" : "text-slate-900"}`}>
                          {formatSchoolScore(x.year)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-1.5 text-[11px] text-slate-600">
              Okul devamsızlığı: <b className="text-slate-900">{sc.absence.unexcused.toLocaleString("tr-TR")}</b> gün özürsüz, toplam{" "}
              <b className="text-slate-900">{totalAbs.toLocaleString("tr-TR")}</b> gün
              <span className="text-slate-400"> (sınır: özürsüz {sc.limits.unexcused}, toplam {sc.limits.total})</span>
            </p>
          </Section>
        );
      }

      case "attendance": {
        if (!caps.attendance || a.total === 0) return null;
        return (
          <Section key={key} title="Devam Durumu" theme={theme}>
            <p className="text-xs text-slate-800">
              {a.total} ders saati: geldi <b>{a.counts.PRESENT}</b>, geç kaldı <b>{a.counts.LATE}</b>, gelmedi <b>{a.counts.ABSENT}</b>, izinli <b>{a.counts.EXCUSED}</b>
              {a.rate !== null && <span className="ml-2 font-bold" style={{ color: accentText }}>· %{a.rate}</span>}
            </p>
          </Section>
        );
      }

      case "homework": {
        const total = hw.counts.DONE + hw.counts.PARTIAL + hw.counts.NOT_DONE + hw.counts.PENDING;
        if (!caps.homework || total === 0) return null;
        return (
          <Section key={key} title="Ödev Durumu" theme={theme}>
            <p className="text-xs text-slate-800">
              {total} ödev: yaptı <b>{hw.counts.DONE}</b>, eksik <b>{hw.counts.PARTIAL}</b>, yapmadı <b>{hw.counts.NOT_DONE}</b>
              {hw.counts.PENDING > 0 && <>, bekliyor <b>{hw.counts.PENDING}</b></>}
              {hw.rate !== null && <span className="ml-2 font-bold" style={{ color: accentText }}>· %{hw.rate}</span>}
            </p>
          </Section>
        );
      }

      case "memorization": {
        if (!caps.memorization || m.total === 0) return null;
        const pending = m.total - m.done - m.partial - m.notDone;
        return (
          <Section key={key} title="Ezber Çizelgesi" theme={theme}>
            <p className="mb-1.5 text-xs text-slate-800">
              {m.total} parça: verdi <b>{m.done}</b>, eksik <b>{m.partial}</b>, veremedi <b>{m.notDone}</b>
              {pending > 0 && <>, dinlenmedi <b>{pending}</b></>}
              {m.debts > 0 && <span className="font-semibold text-red-700"> · {m.debts} gecikmiş</span>}
            </p>
            <ul className="flex flex-wrap gap-1">
              {m.parts.map((p, i) => (
                <li key={i} className={`rounded px-1.5 py-0.5 text-[10.5px] ${isMinimal ? "border border-slate-300 text-slate-800" : MEMORIZATION_STATUS[p.status]?.cls ?? ""}`}>
                  {p.title} · {MEMORIZATION_STATUS[p.status]?.label}
                </li>
              ))}
            </ul>
          </Section>
        );
      }

      case "evaluation": {
        if (!hasRatings && !s.conduct) return null;
        if (form.criteria.length > 0 && hasRatings) {
          return (
            <Section key={key} title="Genel Değerlendirme" theme={theme}>
              <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 print:grid-cols-2">
                {form.criteria.map((c) => {
                  const val = s.ratings[c.id];
                  if (!val) return null;
                  const tone = RATING_TONES[val];
                  return (
                    <div key={c.id} className="flex items-center justify-between gap-2 border-b border-slate-200 py-1 text-xs">
                      <span className="text-slate-700">{c.label}</span>
                      <span
                        className="shrink-0 rounded px-2 py-0.5 text-[10.5px] font-semibold"
                        style={
                          isMinimal
                            ? { border: "1px solid #94a3b8", color: "#0f172a", backgroundColor: "#fff" }
                            : { backgroundColor: tone.bg, color: tone.fg, border: `1px solid ${tone.border}` }
                        }
                      >
                        {form.scale[val] ?? CONDUCT[val]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Section>
          );
        }
        return (
          <Section key={key} title="Adab / Genel Değerlendirme" theme={theme}>
            <p className="text-xs font-semibold text-slate-900">{CONDUCT[s.conduct as Conduct] ?? s.conduct}</p>
          </Section>
        );
      }

      case "comments": {
        if (!comments.length) return null;
        return (
          <Section key={key} title="Hoca ve Mesul Görüşleri" theme={theme}>
            <div className="space-y-2.5">
              {comments.map((cm) => (
                <div
                  key={cm.sourceKey}
                  className={`break-inside-avoid rounded px-3 py-2 text-xs ${isMinimal ? "border border-slate-300 bg-white" : "border"}`}
                  style={isMinimal ? undefined : { backgroundColor: theme === "modern" ? softColor : "#fafafa", borderColor }}
                >
                  <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-bold" style={{ color: isMinimal ? "#0f172a" : accentText }}>{cm.label}</span>
                    {cm.authorName && <span className="text-[10.5px] text-slate-500">{cm.authorName}</span>}
                  </div>
                  <p className="whitespace-pre-line leading-relaxed text-slate-800">{cm.body}</p>
                </div>
              ))}
            </div>
          </Section>
        );
      }

      case "signatures": {
        const sigs = design.signatures.length ? design.signatures : ["Etüt Mesulü", "Veli"];
        return (
          <footer
            key={key}
            className="grid break-inside-avoid gap-6 pt-6 text-center text-xs text-slate-600"
            style={{ gridTemplateColumns: `repeat(${sigs.length}, minmax(0, 1fr))` }}
          >
            {sigs.map((label, idx) => (
              <div key={`${label}-${idx}`} className="border-t border-slate-400 pt-1.5 font-medium">{label}</div>
            ))}
          </footer>
        );
      }
    }
  };

  const articleStyle = {
    "--karne-accent": accentColor,
    "--karne-soft": softColor,
    "--karne-border": borderColor,
    WebkitPrintColorAdjust: "exact",
    printColorAdjust: "exact",
  } as React.CSSProperties;

  const frameCls =
    theme === "classic"
      ? "border-2 p-5 sm:p-7 print:p-[10mm]"
      : isMinimal
        ? "border border-slate-300 p-5 sm:p-7 print:border-0 print:p-[10mm]"
        : "ring-1 ring-slate-200 p-5 sm:p-7 print:ring-0 print:p-[10mm]";

  return (
    <article
      className={`paper karne mx-auto max-w-[210mm] space-y-4 bg-white text-sm text-slate-900 ${preview ? "shadow-sm" : "shadow-sm print:shadow-none"} ${frameCls}`}
      style={theme === "classic" ? { ...articleStyle, borderColor: accentColor } : articleStyle}
    >
      {/* Üst Başlık */}
      {theme === "modern" ? (
        <header
          className="-mx-5 -mt-5 rounded-t-sm px-5 py-4 text-white sm:-mx-7 sm:-mt-7 sm:px-7 print:mx-0 print:mt-0 print:rounded-none"
          style={{ backgroundColor: accentColor }}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              {logoSrc && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoSrc} alt="" className="h-12 w-12 shrink-0 rounded bg-white/95 object-contain p-1" />
              )}
              <div className="min-w-0">
                <div className="text-[11px] font-semibold tracking-widest text-white/85 uppercase">{report.institution}</div>
                <h2 className="font-display truncate text-2xl font-bold leading-tight text-white">{titleText}</h2>
                <div className="text-[11px] text-white/80">{subtitleText}</div>
              </div>
            </div>
            <div className="shrink-0 text-right text-xs text-white/90">
              <div className="font-bold">{s.name}</div>
              <div className="text-[11px] text-white/80">No {s.studentNo} · {report.classroom.name}</div>
            </div>
          </div>
        </header>
      ) : (
        <header
          className={`flex items-center justify-between gap-4 pb-3 ${theme === "classic" ? "border-b-4" : "border-b border-slate-400"}`}
          style={theme === "classic" ? { borderColor: accentColor } : undefined}
        >
          <div className="flex min-w-0 items-center gap-3.5">
            {logoSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoSrc} alt="" className="h-12 w-12 shrink-0 object-contain" />
            )}
            <div className="min-w-0">
              <div className="text-[11px] font-bold tracking-widest uppercase" style={{ color: isMinimal ? "#334155" : accentColor }}>
                {report.institution}
              </div>
              <h2 className="font-display text-2xl font-bold leading-tight text-slate-900">{titleText}</h2>
              <div className="text-[11px] text-slate-500">{subtitleText}</div>
            </div>
          </div>
          <div className="shrink-0 text-right text-xs text-slate-600">
            <div className="text-sm font-bold text-slate-900">{s.name}</div>
            <div>No {s.studentNo} · {report.classroom.name}</div>
            {report.classroom.mentorName && <div className="text-[11px] text-slate-500">Sorumlu: {report.classroom.mentorName}</div>}
          </div>
        </header>
      )}

      {/* Ek Bilgi Şeridi (Kulübü, Okuduğum Kitap vb.) + Modern temada sorumlu */}
      {(s.extras.length > 0 || (theme === "modern" && report.classroom.mentorName)) && (
        <div
          className="flex flex-wrap gap-x-5 gap-y-1 rounded px-3 py-2 text-xs"
          style={{ backgroundColor: softColor, border: `1px solid ${borderColor}` }}
        >
          {theme === "modern" && report.classroom.mentorName && (
            <div><span className="text-slate-500">Sorumlu: </span><b className="text-slate-800">{report.classroom.mentorName}</b></div>
          )}
          {s.extras.map((ex) => (
            <div key={ex.id}>
              <span className="text-slate-500">{ex.label}: </span>
              <span className="font-medium text-slate-900">{ex.value}</span>
            </div>
          ))}
        </div>
      )}

      {design.intro.trim() && (
        <p className="border-l-2 pl-3 text-xs italic text-slate-700" style={{ borderColor: accentColor }}>
          {design.intro}
        </p>
      )}

      {/* Seçili ve sıralanmış bloklar */}
      {design.blocks.map((blockKey) => renderBlock(blockKey))}
    </article>
  );
}
