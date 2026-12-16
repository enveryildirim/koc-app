import Link from "next/link";
import { notFound } from "next/navigation";
import { ATTENDANCE } from "@/modules/schedule";
import { classroomsOf, findStudent, studentOfficialResults, studentPeriodCourses } from "@/modules/enrollment/server";
import { statusesFor } from "@/modules/homework";
import { institutionName, hasCapability, isAccountOwner, requireOwner } from "@/modules/identity/server";
import { EXAM_TYPES, fmtDate, fmtNet, parseSections } from "@/modules/exams";
import { individualExams, studentPeriodExamHistory } from "@/modules/exams/server";
import { Kpi, PageHeader, th, td } from "@/shared/ui/kurum";
import StudentPeriodCourses from "@/modules/enrollment/ui/StudentPeriodCourses";
import StudentPeriodExamHistory from "@/modules/exams/ui/StudentPeriodExamHistory";
import StudentForm from "@/modules/enrollment/ui/StudentForm";
import PrintButton from "@/shared/ui/PrintButton";
import ParentCard from "@/modules/reporting/ui/parent/ParentCard";
import { combinedTopics, topicStatKey } from "@/modules/exams";
import { creditOverview, defaultPeriod, parentLinkToken, studentOverview, studentSuccessScore } from "@/modules/reporting/server";
import StudentCreditCard from "@/modules/reporting/ui/credits/StudentCreditCard";
import ScoreCard from "@/modules/reporting/ui/score/ScoreCard";
import { studentAssessments } from "@/modules/assessment/server";
import StudentAssessments from "@/modules/assessment/ui/StudentAssessments";

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ period?: string; subject?: string; exam?: string }> }) {
  const ownerId = await requireOwner();
  const [{ id }, { period: coursePeriod, subject: focusSubject, exam: focusExam }] = await Promise.all([params, searchParams]);
  const st = await findStudent(ownerId, id);
  if (!st) notFound();
  const [{ results, homework, attendance }, classes, institution, score, assessments, personal, periodCourses, periodExams, periodPreparation, officialResults, manager, credits] = await Promise.all([
    studentOverview(ownerId, st.id),
    classroomsOf(ownerId),
    institutionName(ownerId),
    studentSuccessScore(ownerId, st.id),
    studentAssessments(ownerId, st.id),
    individualExams(ownerId, st.id),
    studentPeriodCourses(ownerId, st.id),
    studentPeriodExamHistory(ownerId, st.id),
    hasCapability(ownerId, "periodCourses"),
    studentOfficialResults(ownerId, id),
    isAccountOwner(),
    creditOverview(ownerId, [id]),
  ]);
  const credit = periodPreparation ? credits.students[0] : undefined;
  const period = defaultPeriod();

  // Sınav türüne göre gruplanmış sonuçlar (birleştirilmiş karne)
  const byType = new Map<string, typeof results>();
  for (const r of results) {
    if (!r.exam.targetStudentId) byType.set(r.exam.type, [...(byType.get(r.exam.type) ?? []), r]);
  }

  const weakTopics = combinedTopics(results)
    .filter((t) => t.rate < 50)
    .sort((a, b) => a.rate - b.rate)
    .slice(0, 15);

  const periodResultCount = new Set(periodExams.flatMap((course) => course.attempts.filter((a) => a.status === "graded").map((a) => a.examId))).size;
  const hw = homework.counts;
  const homeworks = homework.list;
  const att = attendance.counts;
  const absences = attendance.absences.slice(0, 8);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${st.firstName} ${st.lastName}`}
        sub={
          <>
            No: {st.studentNo} ·{" "}
            {st.classroom ? (
              <Link href={`/kurum/siniflar/${st.classroom.id}`} className="hover:underline">{st.classroom.name}</Link>
            ) : st.external ? "Kurum dışı öğrenci" : "Sınıfsız"}
            {st.memberships.length > 0 && (
              <>
                {" · Ayrıca: "}
                {st.memberships.map((m, i) => (
                  <span key={m.id}>
                    {i > 0 && ", "}
                    <Link href={`/kurum/siniflar/${m.classroom.id}`} className="hover:underline">{m.classroom.name}</Link>
                  </span>
                ))}
              </>
            )}
          </>
        }
        back={{ href: "/kurum/ogrenciler", label: "Öğrenciler" }}
        actions={<PrintButton label="Öğrenci raporunu yazdır" />}
      />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Kpi label="Girdiği deneme" value={results.length + periodResultCount} />
        <Kpi label="Ödev yapma" value={homework.rate === null ? "—" : `%${homework.rate}`} hint={`${hw.DONE} yaptı · ${hw.PARTIAL} eksik · ${hw.NOT_DONE} yapmadı`} />
        <Kpi label="Devam" value={attendance.rate === null ? "—" : `%${attendance.rate}`} hint={`${att.ABSENT} gelmedi · ${att.LATE} geç · ${att.EXCUSED} izinli`} />
        <Kpi label="Veli" value={<span className="text-base">{st.parentName || "—"}</span>} hint={st.parentPhone} />
      </div>

      {score && <ScoreCard s={score} />}

      <StudentAssessments items={assessments} hrefBase="/kurum/degerlendirme" />

      <ParentCard
        institution={institution}
        canShare={manager}
        from={period.from}
        to={period.to}
        student={{
          id: st.id,
          name: `${st.firstName} ${st.lastName}`,
          studentNo: st.studentNo,
          className: st.classroom?.name ?? "",
          parentName: st.parentName,
          parentPhone: st.parentPhone,
          token: parentLinkToken(st),
          sharedAt: st.parentSharedAt?.toISOString() ?? null,
          viewedAt: st.parentViewedAt?.toISOString() ?? null,
          note: st.parentNote,
        }}
      />

      {!!periodCourses.length && <StudentPeriodCourses courses={periodCourses} period={coursePeriod}
        results={periodPreparation ? officialResults : undefined} editable={periodPreparation && manager} />}
      {credit && <StudentCreditCard studentId={st.id} summary={credit.summary} settings={credits.settings} editable={manager} />}
      {!!periodExams.length && <StudentPeriodExamHistory studentId={st.id} courses={periodExams} focusSubject={focusSubject} focusExam={focusExam} />}

      <section id="sinavlar" className="scroll-mt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Sınavlar</h2>
          <div className="no-print flex flex-wrap gap-2">
            {periodPreparation && periodCourses[0] && <Link className="btn-secondary"
              href={`/kurum/denemeler/kisisel?${new URLSearchParams({ period: `${periodCourses[0].academicYearId}:${periodCourses[0].term}`, student: st.id })}`}>Bu öğrenciyle dönem denemesi hazırla</Link>}
            <Link href={`/kurum/denemeler/havuzdan?student=${st.id}`} className="btn-secondary">Özel deneme hazırla</Link>
          </div>
        </div>
        {personal.length > 0 && (
          <div className="card mb-4 overflow-hidden">
            <h3 className="card-title border-b border-rule px-4 py-3">Özel denemeler</h3>
            <ul className="divide-y divide-rule/70">
              {personal.map((exam) => (
                <li key={exam.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-sm">
                  <div>
                    <Link href={`/kurum/denemeler/${exam.id}`} className="font-medium hover:text-brand-600">{exam.name}</Link>
                    <p className="text-xs text-lead">{fmtDate(exam.date)} · {exam.results[0] ? `${fmtNet(exam.results[0].totalNet)} net` : "Sonuç bekleniyor"}</p>
                  </div>
                  <div className="no-print flex flex-wrap gap-3">
                    <Link href={`/kurum/denemeler/${exam.id}/kitapcik`} className="text-brand-600 hover:underline">Kitapçık</Link>
                    {exam.results[0] && <Link href={`/kurum/denemeler/${exam.id}/karne/${exam.results[0].id}`} className="text-brand-600 hover:underline">Karne</Link>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {results.length === 0 && personal.length === 0 && periodExams.length === 0 && <div className="card p-6 text-sm text-lead">Henüz deneme sonucu yok.</div>}
        {[...byType.entries()].map(([type, results]) => {
          const secs = parseSections(results[results.length - 1].exam.sections);
          const stats = results.map((r) => JSON.parse(r.stats) as { d: number; y: number; b: number; net: number }[]);
          const avg = secs.map((_, si) => stats.reduce((s, x) => s + (x[si]?.net ?? 0), 0) / stats.length);
          const avgTotal = results.reduce((s, r) => s + r.totalNet, 0) / results.length;
          const maxNet = secs.reduce((s, x) => s + x.count, 0);
          return (
            <div key={type} className="card mb-4 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule/70 px-4 py-3">
                <h3 className="card-title">
                  {EXAM_TYPES[type]?.label ?? type} · {results.length} sınav
                  <Link href={`/kurum/ogrenciler/${st.id}/birlesik?type=${type}`} className="no-print ml-3 text-xs font-medium text-brand-600 hover:underline">
                    Birleştirilmiş karne
                  </Link>
                </h3>
                <NetTrend values={results.map((r) => r.totalNet)} max={maxNet} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-paper">
                    <tr>
                      <th className={th}>Sınav</th>
                      <th className={th}>Tarih</th>
                      {secs.map((s) => (
                        <th key={s.name} className={`${th} text-right`}>{s.name}</th>
                      ))}
                      <th className={`${th} text-right`}>Toplam net</th>
                      <th className={`${th} text-right`}>Puan</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule/70">
                    {results.map((r, i) => (
                      <tr key={r.id}>
                        <td className={`${td} font-medium`}>{r.exam.name}</td>
                        <td className={`${td} text-lead`}>{fmtDate(r.exam.date)}</td>
                        {secs.map((s, si) => (
                          <td key={s.name} className={`${td} text-right tabular-nums`}>{fmtNet(stats[i][si]?.net ?? 0)}</td>
                        ))}
                        <td className={`${td} text-right font-bold tabular-nums`}>{fmtNet(r.totalNet)}</td>
                        <td className={`${td} text-right tabular-nums`}>{fmtNet(r.score)}</td>
                        <td className={`${td} text-right`}>
                          <Link className="no-print text-brand-600 hover:underline" href={`/kurum/denemeler/${r.examId}/karne/${r.id}`}>Karne</Link>
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-graphite bg-paper font-semibold">
                      <td className={td} colSpan={2}>Ortalama (birleştirilmiş)</td>
                      {avg.map((a, si) => (
                        <td key={si} className={`${td} text-right tabular-nums`}>{fmtNet(a)}</td>
                      ))}
                      <td className={`${td} text-right tabular-nums`}>{fmtNet(avgTotal)}</td>
                      <td className={`${td} text-right tabular-nums`}>{fmtNet(results.reduce((a, r) => a + r.score, 0) / results.length)}</td>
                      <td />
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </section>

      {weakTopics.length > 0 && (
        <section className="card p-4">
          <h2 className="card-title">Konu eksikleri <span className="font-sans text-[13px] font-normal text-lead [font-stretch:100%]">(tüm denemelerde doğru oranı %50’nin altında)</span></h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {weakTopics.map((t) => (
              <span key={topicStatKey(t)} className="rounded-lg bg-red-50 px-2.5 py-1 text-xs text-red-800 ring-1 ring-red-100">
                {t.topic || "Kazanım"} <span className="text-red-700">· {t.section}</span> <b>%{t.rate}</b> · {t.questions} soru{t.latestDate ? ` · Son ölçüm ${fmtDate(t.latestDate)}` : ""}
              </span>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="card overflow-x-auto">
          <h2 className="border-b border-rule/70 px-4 py-3 card-title">Son ödevler</h2>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-rule/70">
              {homeworks.slice(0, 8).map((h) => (
                <tr key={h.id}>
                  <td className={td}>
                    <Link href={`/kurum/odevler/${h.homeworkId}`} className="hover:text-brand-600">{h.homework.title}</Link>
                    <div className="text-xs text-lead">{h.homework.subject} · teslim {fmtDate(h.homework.dueDate)}</div>
                  </td>
                  <td className={`${td} text-right`}>
                    <span className={`badge ${statusesFor(h.homework.kind)[h.status]?.cls}`}>{statusesFor(h.homework.kind)[h.status]?.label}</span>
                  </td>
                </tr>
              ))}
              {homeworks.length === 0 && (
                <tr><td className={`${td} text-lead`}>Ödev kaydı yok.</td></tr>
              )}
            </tbody>
          </table>
        </section>
        <section className="card overflow-x-auto">
          <h2 className="border-b border-rule/70 px-4 py-3 card-title">Son devamsızlıklar</h2>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-rule/70">
              {absences.map((a) => (
                <tr key={a.id}>
                  <td className={td}>
                    {fmtDate(a.session.date)} · {a.session.startTime}
                    <div className="text-xs text-lead">{a.session.subject}</div>
                  </td>
                  <td className={`${td} text-right`}>
                    <span className={`badge ${ATTENDANCE[a.status]?.cls}`}>{ATTENDANCE[a.status]?.label}{a.status === "LATE" && a.lateMinutes !== null ? ` · ${a.lateMinutes} dk` : ""}</span>
                  </td>
                </tr>
              ))}
              {absences.length === 0 && (
                <tr><td className={`${td} text-lead`}>Devamsızlık yok. </td></tr>
              )}
            </tbody>
          </table>
        </section>
      </div>

      {/* Nadiren gereken form kapalı durur; sayfa kısalır */}
      <details className="no-print card">
        <summary className="flex min-h-11 cursor-pointer items-center px-4 select-none card-title">Öğrenci bilgilerini düzenle</summary>
        <div className="border-t border-rule/70 px-4 py-5 sm:px-6">
        <StudentForm
          classes={classes.map((c) => ({ id: c.id, name: c.name }))}
          studentId={st.id}
          initial={{
            studentNo: st.studentNo,
            firstName: st.firstName,
            lastName: st.lastName,
            classroomId: st.classroomId ?? "",
            phone: st.phone,
            parentName: st.parentName,
            parentPhone: st.parentPhone,
            external: st.external,
          }}
        />
        </div>
      </details>
    </div>
  );
}

/** Küçük net gelişim grafiği (SVG). */
function NetTrend({ values, max }: { values: number[]; max: number }) {
  if (values.length < 2) return null;
  const w = 160;
  const h = 36;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (w - 8) + 4, h - 4 - (Math.max(0, v) / max) * (h - 8)]);
  const up = values[values.length - 1] >= values[0];
  return (
    <div className="flex items-center gap-2 text-xs text-lead">
      Net gelişimi
      <svg width={w} height={h} className="overflow-visible">
        <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={up ? "#059669" : "#dc2626"} strokeWidth={2} />
        {pts.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={2.5} fill={up ? "#059669" : "#dc2626"} />
        ))}
      </svg>
      <span className={up ? "font-semibold text-emerald-700" : "font-semibold text-red-700"}>
        {up ? "▲" : "▼"} {fmtNet(Math.abs(values[values.length - 1] - values[0]))}
      </span>
    </div>
  );
}
