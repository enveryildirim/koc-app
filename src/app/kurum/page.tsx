import Link from "next/link";
import { requireUser } from "@/modules/identity/server";
import { institutionDashboard, periodFlow, readinessOverview, schoolWatchList, setupSteps, successScores } from "@/modules/reporting/server";
import PeriodFlow from "@/modules/reporting/ui/PeriodFlow";
import { READINESS_LABELS } from "@/modules/reporting";
import { READINESS_TONES, ReadinessChip } from "@/modules/reporting/ui/readiness/ReadinessChip";
import SetupGuide from "@/modules/reporting/ui/SetupGuide";
import { SCORE_RULES } from "@/modules/reporting";
import { DAYS } from "@/modules/schedule";
import LessonDay from "@/modules/schedule/ui/LessonDay";
import { EXAM_TYPES, fmtNet } from "@/modules/exams";
import { academicTermOn, activeAcademicYear } from "@/modules/enrollment/server";
import { ALL_KINDS, behindTone, daysLeftLabel, termWeek, defaultPlanStart, schoolYearLabel, schoolYearOf } from "@/modules/planning";
import { calendarFeed, holidaysBetween, holidaysOn, nextOfficialExam, planOverview, upcomingSchoolExams } from "@/modules/planning/server";
import { addDays, fmtDay, ymd } from "@/shared/date";
import { Kpi, PageHeader, th, td } from "@/shared/ui/kurum";
import { memorizationDebts, upcomingPerformanceTasks } from "@/modules/homework/server";
import { ABSENCE_STATUS, GRADE_DROP, SCHOOL_RISK, formatSchoolScore } from "@/modules/enrollment";
import { experienceFor } from "./_turler/sunucu";

export const dynamic = "force-dynamic";

const dayMonth = (d: string | Date, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" }) =>
  fmtDay(typeof d === "string" ? d : ymd(d), o);

/**
 * Bugünün kokpiti: günün dersleri ve yoklaması, önümüzdeki hafta, dikkat isteyenler. Bölümler birimin açık
 * yeteneklerine göre gösterilir; kurulum rehberinin adımları birimin türünden gelir (app/kurum/_turler).
 */
export default async function Page() {
  const user = await requireUser();
  const ownerId = user.id;
  // Her şey birlikte yüklenir (önce özet, sonra geri kalanı diye bekleme yok); "bugün" özetle aynı hesaptır
  const today = ymd();
  const [academicYear, experience, term] = await Promise.all([activeAcademicYear(ownerId), experienceFor(ownerId), academicTermOn(ownerId, today)]);
  // Dönem (dahili derste devre) tanımlıysa başlıkta dönemin ders haftası; kurum geneli tatil haftaları sayılmaz
  const termHolidays = term ? (await holidaysBetween(ownerId, term.startsOn, term.endsOn)).list.filter((h) => !h.classroomId) : [];
  const termNow = term ? { name: term.name, ...termWeek(term, today, termHolidays) } : null;
  const year = academicYear?.year ?? schoolYearOf(today);
  const can = experience.capabilities;
  const exams_ = can.commonExams || can.periodCourses;
  const [d, week, holidays, plans, scores, setup, readiness, officialExam, debts, schoolWatch, schoolExams, tasks, flow] = await Promise.all([
    institutionDashboard(ownerId),
    calendarFeed(ownerId, { from: addDays(today, 1), to: addDays(today, 7) }),
    holidaysOn(ownerId, today),
    planOverview(ownerId, year, today),
    successScores(ownerId),
    user.manager ? setupSteps(ownerId, experience.setup) : null,
    can.readiness ? readinessOverview(ownerId) : null,
    nextOfficialExam(ownerId, today),
    can.memorization ? memorizationDebts(ownerId, today) : null,
    can.schoolRecords ? schoolWatchList(ownerId, { includeRisk: experience.schoolRisk }) : null,
    can.schoolRecords ? upcomingSchoolExams(ownerId, today) : null,
    can.performanceTasks ? upcomingPerformanceTasks(ownerId, today) : null,
    // Dönem akışının bağlantıları yönetici sayfalarına gider
    experience.periodFlow && user.manager ? periodFlow(ownerId, { aolSync: can.aolSync }) : null,
  ]);
  // Açık lise: hazır olmayan dersi en çok olan öğrenciler (Hazırlık sayfasının ilk satırları)
  const readinessPairs = readiness ? readiness.students.reduce((sum, s) => sum + s.courses.length, 0) : 0;
  const atRisk = readiness ? readiness.students.filter((s) => s.counts.notReady > 0)
    .sort((a, b) => b.counts.notReady - a.counts.notReady || a.name.localeCompare(b.name, "tr")).slice(0, 6) : [];
  const { dow, exams, attendance, homework } = d;
  const lastExam = exams[0];
  const weekNo = Math.floor((Date.parse(today) - Date.parse(defaultPlanStart(year))) / (7 * 86400000)) + 1;
  const behind = plans.flatMap(({ plan, ...p }) => (plan && plan.progress.behindWeeks > 0 ? [{ ...p, plan }] : []));
  const takenCount = d.todaySlots.filter((s) => s.taken).length;
  const holidayFor = (classroomId: string) => holidays.find((h) => !h.classroomId || h.classroomId === classroomId);
  const lesson = (s: (typeof d.todaySlots)[number]) => {
    const holiday = !s.taken && holidayFor(s.classroomId);
    return {
      key: s.id,
      href: `/kurum/yoklama/al?slot=${s.id}&date=${today}`,
      startTime: s.startTime,
      endTime: s.endTime,
      classroom: s.classroom.name,
      subject: s.subject,
      teacher: s.teacher.name,
      lessonType: s.lessonType,
      state: (s.taken ? "taken" : holiday ? "holiday" : "pending") as "taken" | "holiday" | "pending",
      detail: holiday ? "tatil" : undefined,
    };
  };
  const mine = user.staff ? d.todaySlots.filter((s) => s.teacherId === user.staff?.teacherId) : [];


  return (
    <div>
      <PageHeader
        title={`${DAYS[dow]}, ${dayMonth(today)}`}
        sub={
          holidays.length
            ? `Bugün takvimde tatil: ${holidays.map((h) => h.title).join(", ")}.`
            : termNow
              ? `${schoolYearLabel(year)} · ${termNow.name} · ${termNow.week === null ? "izin haftası" : `${termNow.week}/${termNow.weeks}. hafta`}`
            : weekNo >= 1 && weekNo <= 52
              ? `${schoolYearLabel(year)} eğitim yılının ${weekNo}. haftası`
              : `${schoolYearLabel(year)} eğitim yılı`
        }
      />

      {setup && <SetupGuide steps={setup} />}
      {flow && <PeriodFlow flow={flow} readiness={readiness?.scope ? readiness.totals : null} aolSync={can.aolSync} />}

      {/* Geri bildirim: destek talebi hesapla açılır; kişisel linkle giren personel görmez */}
      {user.email && (
        <p className="mb-4 text-[13px] text-lead">
          Eksik, zor ya da yanlış gelen bir şey mi var?{" "}
          <Link href="/destek/yeni?category=REQUEST&from=%2Fkurum" className="text-brand-600 hover:underline">İstek olarak yazın</Link>
          ; her istek okunur ve yanıtlanır.
        </p>
      )}

      <div className="mb-6 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Kpi label="Öğrenci" value={d.studentCount} hint={`${d.classCount} sınıfta`} />
        {can.attendance && <Kpi label="Derse devam" value={attendance.rate === null ? "—" : `%${attendance.rate}`} hint={`Son 30 günde ${attendance.absent} kez gelinmedi`} />}
        {can.homework && <Kpi label="Ödev yapma" value={homework.rate === null ? "—" : `%${homework.rate}`} hint={`Son 30 günde ${homework.notDone} ödev yapılmadı`} />}
        {readiness?.scope && <Kpi
          label="Sınava hazır ders"
          value={readinessPairs ? `%${Math.round((readiness.totals.ready * 100) / readinessPairs)}` : "—"}
          hint={`${readiness.totals.notReady} hazır değil, ${readiness.totals.borderline} sınırda`}
        />}
        {officialExam && <Kpi
          label={officialExam.days > 1 ? "Sınava kalan" : "Sınav"}
          value={daysLeftLabel(officialExam.days)}
          hint={`${officialExam.title}, ${fmtDay(officialExam.startDate, { day: "numeric", month: "long" })}`}
        />}
        {can.commonExams && <Kpi
          label="Son deneme ortalaması"
          value={lastExam && lastExam.avgNet !== null ? fmtNet(lastExam.avgNet) : "—"}
          hint={lastExam ? `${lastExam.name}, ${lastExam.participants} öğrenci` : "Henüz sonuç girilmedi"}
        />}
      </div>

      {/* Masaüstünde iki sütun (solda dersler ve denemeler, sağda hafta ve dikkat); telefonda "Dikkat isteyenler" en üstte */}
      <div className="grid grid-cols-1 gap-10 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:grid-rows-[auto_1fr]">
        <section aria-labelledby={can.schedule ? "bugun" : readiness?.scope ? "hazirlik-baslik" : "denemeler-baslik"} className="xl:row-span-2">
          {can.schedule && <>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="bugun" className="text-xl font-semibold">Bugünün dersleri</h2>
            {d.todaySlots.length > 0 && (
              <div className="flex items-center gap-3">
                <span className="num text-sm text-lead">
                  <b className="text-graphite">{takenCount}</b> / {d.todaySlots.length} yoklama alındı
                </span>
                <Link href="/kurum/yoklama" className="btn-primary">Yoklama al</Link>
              </div>
            )}
          </div>
          {d.todaySlots.length === 0 ? (
            <p className="rounded-lg border border-dashed border-lead/40 px-5 py-8 text-lead">
              Bugün programda ders yok. Etüt veya ek ders için <Link href="/kurum/yoklama" className="font-semibold text-graphite underline decoration-ink/40 underline-offset-4">yoklama sayfasını</Link> kullanabilirsiniz.
            </p>
          ) : (
            <>
              {/* Etüt mesulünün kendi dersleri üstte ayrıca */}
              {mine.length > 0 && (
                <>
                  <h3 className="mb-2 text-sm font-semibold text-lead">Derslerim</h3>
                  <LessonDay lessons={mine.map(lesson)} />
                  <h3 className="mt-6 mb-2 text-sm font-semibold text-lead">Bütün dersler</h3>
                </>
              )}
              <LessonDay lessons={d.todaySlots.map(lesson)} />
            </>
          )}
          </>}

          {readiness?.scope && <>
          <div className={`${can.schedule ? "mt-10 " : ""}mb-3 flex flex-wrap items-baseline justify-between gap-3`}>
            <h2 id="hazirlik-baslik" className="text-xl font-semibold">Sınava hazırlık</h2>
            <Link href="/kurum/hazirlik" className="text-sm text-lead hover:text-graphite">Hazırlık matrisini aç</Link>
          </div>
          <p className="mb-3 flex flex-wrap gap-2 text-sm">
            {(["notReady", "borderline", "ready", "untested"] as const).map((st) => (
              <Link key={st} href={`/kurum/hazirlik?durum=${st}`} className={`rounded px-2 py-0.5 ring-1 ${READINESS_TONES[st]}`}>
                {READINESS_LABELS[st]} <b className="num">{readiness.totals[st]}</b>
              </Link>
            ))}
          </p>
          {atRisk.length > 0 ? (
            <ul className="divide-y divide-rule/70 rounded-lg ring-1 ring-rule">
              {atRisk.map((s) => (
                <li key={s.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2">
                  <Link href={`/kurum/ogrenciler/${s.id}`} className="w-44 shrink-0 font-semibold hover:text-ink">{s.name}</Link>
                  <span className="flex min-w-0 flex-1 flex-wrap gap-1">
                    {s.courses.filter((c) => c.status === "notReady").slice(0, 4).map((c) => (
                      <ReadinessChip key={c.subjectId} name={c.name} status={c.status} score={c.score} previous={c.previous} exam={c.exam} />
                    ))}
                    {s.counts.notReady > 4 && <span className="text-xs text-lead">ve {s.counts.notReady - 4} ders daha</span>}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-lead">{readiness.totals.untested === readinessPairs ? "Bu dönemde sonucu girilmiş dönem denemesi yok." : "Hazır olmayan ders yok."}</p>
          )}
          </>}

          {exams_ && <>
          <h2 id="denemeler-baslik" className={`${can.schedule || readiness?.scope ? "mt-10 " : ""}mb-3 text-xl font-semibold`}>Son denemeler</h2>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-rule">
                  <th className={th}>Deneme</th>
                  <th className={th}>Tarih</th>
                  <th className={`${th} text-right`}>Katılım</th>
                  <th className={`${th} text-right`}>Ortalama net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {exams.map((e) => (
                  <tr key={e.id}>
                    <td className={td}>
                      <Link href={`/kurum/denemeler/${e.id}`} className="font-semibold hover:text-ink">{e.name}</Link>
                      <span className="ml-2 text-[13px] text-lead">{EXAM_TYPES[e.type]?.label}</span>
                    </td>
                    <td className={`${td} whitespace-nowrap text-lead`}>{dayMonth(e.date)}</td>
                    <td className={`${td} text-right`}>{e.participants}</td>
                    <td className={`${td} text-right font-semibold`}>{e.avgNet !== null ? fmtNet(e.avgNet) : "—"}</td>
                  </tr>
                ))}
                {exams.length === 0 && (
                  <tr>
                    <td className={`${td} text-lead`} colSpan={4}>
                      Sonucu girilmiş deneme yok. <Link href="/kurum/denemeler" className="font-semibold text-graphite underline decoration-ink/40 underline-offset-4">Denemeleri açın</Link>.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          </>}
        </section>

          <section aria-labelledby="hafta" className="xl:col-start-2">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 id="hafta" className="text-xl font-semibold">Önümüzdeki 7 gün</h2>
              <Link href="/kurum/takvim" className="text-sm text-lead hover:text-graphite">Takvimi aç</Link>
            </div>
            {week.length === 0 ? (
              <p className="text-lead">Takvimde kayıt yok.</p>
            ) : (
              <ul className="space-y-2.5">
                {week.slice(0, 8).map((i) => {
                  const k = ALL_KINDS[i.kind] ?? ALL_KINDS.OTHER;
                  const body = (
                    <>
                      <span className="w-[4.5rem] shrink-0 text-[13px] text-lead">{dayMonth(i.start, { day: "numeric", month: "short", weekday: "short" })}</span>
                      <span className={`mt-1.5 size-2 shrink-0 rounded-full ${k.dot}`} aria-hidden="true" />
                      <span className="min-w-0">
                        {i.title}
                        <span className="block text-[13px] text-lead">
                          {k.label}
                          {i.classroom && `, ${i.classroom}`}
                        </span>
                      </span>
                    </>
                  );
                  return (
                    <li key={i.key}>
                      {i.href ? (
                        <Link href={i.href} className="flex gap-3 hover:text-ink">{body}</Link>
                      ) : (
                        <div className="flex gap-3">{body}</div>
                      )}
                    </li>
                  );
                })}
                {week.length > 8 && <li className="pl-[5.25rem] text-sm text-lead">ve {week.length - 8} kayıt daha</li>}
              </ul>
            )}
          </section>

          {(can.successScore || can.yearPlan || can.attendance || can.homework || can.memorization || can.schoolRecords || can.performanceTasks) && <section aria-labelledby="dikkat" className="max-xl:order-first xl:col-start-2">
            <h2 id="dikkat" className="mb-3 text-xl font-semibold">Dikkat isteyenler</h2>
            <div className="space-y-6">
              {can.successScore && <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <h3 className="card-title">Risk durumuna düşenler, son {SCORE_RULES.trendDays} gün</h3>
                  <Link href="/kurum/analiz?tab=score&level=RISK" className="text-sm text-lead hover:text-graphite">
                    Risk altında {scores.levelCounts.RISK}
                  </Link>
                </div>
                {scores.newlyRisk.length === 0 ? (
                  <p className="text-sm text-lead">Bu dönemde risk durumuna düşen öğrenci yok.</p>
                ) : (
                  <ul className="divide-y divide-rule/70 border-y border-rule/70 text-sm">
                    {scores.newlyRisk.slice(0, 5).map((r) => (
                      <li key={r.id}>
                        <Link href={`/kurum/ogrenciler/${r.id}`} className="block py-2 hover:text-ink">
                          <span className="flex justify-between gap-3">
                            <span>
                              {r.name} <span className="text-lead">{r.className}</span>
                            </span>
                            <span className="num whitespace-nowrap text-red-700">
                              {r.prevScore} → {r.score}
                            </span>
                          </span>
                          {r.reasons[0] && <span className="block text-[13px] text-lead">{r.reasons[0]}</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>}
              {(schoolExams || tasks) && <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <h3 className="card-title">Yaklaşan okul yazılıları ve görevler</h3>
                  <Link href="/kurum/takvim" className="text-sm text-lead hover:text-graphite">Takvim</Link>
                </div>
                {!schoolExams?.length && !tasks?.length ? (
                  <p className="text-sm text-lead">
                    Önümüzdeki günlerde okul yazılısı ya da performans görevi teslimi yok. Okul yazılılarını takvime “Okul yazılısı” türüyle girin.
                  </p>
                ) : (
                  <ul className="divide-y divide-rule/70 border-y border-rule/70 text-sm">
                    {(schoolExams ?? []).slice(0, 5).map((e) => (
                      <li key={e.id} className="flex justify-between gap-3 py-2">
                        <span>
                          <span className="badge mr-1.5 bg-rose-50 text-rose-800">Yazılı</span>
                          {e.title} <span className="text-lead">{e.classroom ?? "Tüm kurum"}</span>
                        </span>
                        <span className={`num whitespace-nowrap ${e.days <= 3 ? "font-semibold text-rose-700" : "text-lead"}`}>{e.days === 0 ? "bugün" : `yazılıya ${e.days} gün`}</span>
                      </li>
                    ))}
                    {(tasks ?? []).slice(0, 5).map((t) => (
                      <li key={t.id}>
                        <Link href={`/kurum/odevler/${t.id}`} className="flex justify-between gap-3 py-2 hover:text-ink">
                          <span>
                            <span className="badge mr-1.5 bg-orange-50 text-orange-800">Görev</span>
                            {t.subject && `${t.subject}: `}{t.title} <span className="text-lead">{t.classroom}</span>
                            {t.pending > 0 && <span className="block text-[13px] text-lead">{t.pending}/{t.total} öğrenci henüz teslim etmedi</span>}
                          </span>
                          <span className={`num whitespace-nowrap ${t.days <= 2 ? "font-semibold text-orange-700" : "text-lead"}`}>{t.days === 0 ? "bugün" : `teslime ${t.days} gün`}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>}
              {can.schoolRecords && <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <h3 className="card-title">{experience.schoolRisk ? "Okulda devamsızlık ve zayıf ders" : "Okulda devamsızlık sınırı"}</h3>
                  <Link href="/kurum/okul-devamsizligi" className="text-sm text-lead hover:text-graphite">Okul devamsızlığı</Link>
                </div>
                {!schoolWatch?.rows.length ? (
                  <p className="text-sm text-lead">
                    {experience.schoolRisk ? "Devamsızlık sınırına yaklaşan ya da zayıf dersi olan öğrenci yok." : "Devamsızlık sınırına yaklaşan öğrenci yok."}
                  </p>
                ) : (
                  <ul className="divide-y divide-rule/70 border-y border-rule/70 text-sm">
                    {schoolWatch.rows.slice(0, 6).map((r) => (
                      <li key={r.studentId}>
                        <Link href={`/kurum/ogrenciler/${r.studentId}`} className="block py-2 hover:text-ink">
                          <span className="flex justify-between gap-3">
                            <span>{r.name}</span>
                            <span className={`whitespace-nowrap ${r.absence.status === "over" || r.risk === "repeat" ? "text-red-700" : "text-amber-800"}`}>
                              {[r.absence.status !== "ok" && ABSENCE_STATUS[r.absence.status], experience.schoolRisk && r.risk !== "none" && SCHOOL_RISK[r.risk]].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                          <span className="block truncate text-[13px] text-lead">
                            {[
                              r.absence.status !== "ok" && `Özürsüz ${r.absence.unexcused.toLocaleString("tr-TR")}/${schoolWatch.limits.unexcused}, toplam ${(r.absence.excused + r.absence.unexcused).toLocaleString("tr-TR")}/${schoolWatch.limits.total} gün`,
                              experience.schoolRisk && r.weak.length > 0 && `Zayıf: ${r.weak.join(", ")}`,
                            ].filter(Boolean).join(" · ")}
                          </span>
                        </Link>
                      </li>
                    ))}
                    {schoolWatch.rows.length > 6 && <li className="py-2 text-[13px] text-lead">ve {schoolWatch.rows.length - 6} öğrenci daha</li>}
                  </ul>
                )}
              </div>}
              {can.schoolRecords && <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <h3 className="card-title">Notu düşen öğrenciler</h3>
                  <Link href="/kurum/okul-notlari" className="text-sm text-lead hover:text-graphite">Okul notları</Link>
                </div>
                {!schoolWatch?.drops.length ? (
                  <p className="text-sm text-lead">Son notu öncekinden {GRADE_DROP} puan ya da daha fazla düşen öğrenci yok.</p>
                ) : (
                  <ul className="divide-y divide-rule/70 border-y border-rule/70 text-sm">
                    {schoolWatch.drops.slice(0, 6).map((r) => (
                      <li key={r.studentId}>
                        <Link href={`/kurum/ogrenciler/${r.studentId}`} className="block py-2 hover:text-ink">
                          <span className="flex justify-between gap-3">
                            <span>{r.name}</span>
                            <span className="num whitespace-nowrap text-amber-800">{r.drops.length === 1 ? r.drops[0].subject : `${r.drops.length} düşüş`}</span>
                          </span>
                          <span className="block truncate text-[13px] text-lead">
                            {r.drops.map((d) => `${d.subject}: ${d.to} ${formatSchoolScore(d.after)} (${d.from} ${formatSchoolScore(d.before)})`).join(" · ")}
                          </span>
                        </Link>
                      </li>
                    ))}
                    {schoolWatch.drops.length > 6 && <li className="py-2 text-[13px] text-lead">ve {schoolWatch.drops.length - 6} öğrenci daha</li>}
                  </ul>
                )}
              </div>}
              {debts && <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <h3 className="card-title">Ezberde geride kalanlar</h3>
                  <Link href="/kurum/ezber" className="text-sm text-lead hover:text-graphite">Ezber çizelgesi</Link>
                </div>
                {debts.length === 0 ? (
                  <p className="text-sm text-lead">Teslimi geçmiş, verilmemiş ezber parçası yok.</p>
                ) : (
                  <ul className="divide-y divide-rule/70 border-y border-rule/70 text-sm">
                    {debts.slice(0, 5).map((s) => (
                      <li key={s.id}>
                        <Link href={`/kurum/ogrenciler/${s.id}`} className="block py-2 hover:text-ink">
                          <span className="flex justify-between gap-3">
                            <span>{s.name} <span className="text-lead">{s.parts[0].classroom}</span></span>
                            <span className="num whitespace-nowrap text-red-700">{s.parts.length} parça gecikmiş</span>
                          </span>
                          <span className="block truncate text-[13px] text-lead">{s.parts.map((p) => p.title).join(", ")}</span>
                        </Link>
                      </li>
                    ))}
                    {debts.length > 5 && <li className="py-2 text-[13px] text-lead">ve {debts.length - 5} öğrenci daha</li>}
                  </ul>
                )}
              </div>}
              {can.yearPlan && <div>
                <h3 className="mb-1.5 card-title">Yıllık plana göre geride</h3>
                {behind.length === 0 ? (
                  <p className="text-sm text-lead">Planı olan bütün dersler takvimde.</p>
                ) : (
                  <ul className="divide-y divide-rule/70 border-y border-rule/70 text-sm">
                    {behind.map((b) => (
                      <li key={b.plan.id}>
                        <Link href={`/kurum/takvim/plan/${b.plan.id}`} className="flex justify-between gap-3 py-2 hover:text-ink">
                          <span><b>{b.classroom}</b> {b.subject}</span>
                          <span className={`num ${behindTone(b.plan.progress.behindWeeks).text}`}>{b.plan.progress.behindWeeks} hafta</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>}
              {can.attendance && <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <h3 className="card-title">En çok devamsızlık, son 30 gün</h3>
                  <Link href="/kurum/raporlar" className="text-sm text-lead hover:text-graphite">Devam raporu</Link>
                </div>
                {d.topAbsentees.length === 0 ? (
                  <p className="text-sm text-lead">Devamsızlık kaydı yok.</p>
                ) : (
                  <ul className="divide-y divide-rule/70 border-y border-rule/70 text-sm">
                    {d.topAbsentees.slice(0, 5).map(({ student: st, absent }) => (
                      <li key={st.id}>
                        <Link href={`/kurum/ogrenciler/${st.id}`} className="flex justify-between gap-3 py-2 hover:text-ink">
                          <span>
                            {st.firstName} {st.lastName} <span className="text-lead">{st.classroom?.name}</span>
                          </span>
                          <span className="num whitespace-nowrap text-red-700">{absent} ders</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>}
              {can.homework && d.upcomingHomework.length > 0 && (
                <div>
                  <h3 className="mb-1.5 card-title">Teslimi yaklaşan ödevler</h3>
                  <ul className="divide-y divide-rule/70 border-y border-rule/70 text-sm">
                    {d.upcomingHomework.map((h) => (
                      <li key={h.id}>
                        <Link href={`/kurum/odevler/${h.id}`} className="flex justify-between gap-3 py-2 hover:text-ink">
                          <span className="min-w-0 truncate">
                            <b>{h.assignee}</b> {h.title}
                          </span>
                          <span className="whitespace-nowrap text-lead">{dayMonth(h.dueDate, { day: "numeric", month: "short" })}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>}
      </div>
    </div>
  );
}
