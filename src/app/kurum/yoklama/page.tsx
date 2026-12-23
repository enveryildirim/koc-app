import Link from "next/link";
import { classroomsOf } from "@/modules/enrollment/server";
import { dayOfWeek, fmtDay, ymd } from "@/shared/date";
import { DAYS } from "@/modules/schedule";
import { institutionName, requireUser } from "@/modules/identity/server";
import { absenceNotices } from "@/modules/reporting/server";
import AbsenceNoticePanel from "@/modules/reporting/ui/parent/AbsenceNoticePanel";
import { experienceFor } from "../_turler/sunucu";
import { lessonsOn, listCourses, listSlots, listTeachers } from "@/modules/schedule/server";
import { holidaysOn } from "@/modules/planning/server";
import { Empty, PageHeader } from "@/shared/ui/kurum";
import FirstUse from "@/shared/ui/FirstUse";
import DateNav from "@/modules/schedule/ui/DateNav";
import ExtraLessonForm from "@/modules/schedule/ui/ExtraLessonForm";
import LessonDay from "@/modules/schedule/ui/LessonDay";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requireUser();
  const ownerId = user.id;
  const { date: asked } = await searchParams;
  const today = ymd();
  const date = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : today;
  const dow = dayOfWeek(date);

  const [lessons, classrooms, teachers, holidays, courses] = await Promise.all([
    lessonsOn(ownerId, date),
    classroomsOf(ownerId),
    listTeachers(ownerId),
    holidaysOn(ownerId, date),
    listCourses(ownerId),
  ]);
  // Ortaokul: o gün gelmeyenlerin velisine aynı gün bildirim (türün deneyiminden)
  const { absenceNotice } = await experienceFor(ownerId);
  const [notices, institution] = absenceNotice ? await Promise.all([absenceNotices(ownerId, date), institutionName(ownerId)]) : [[], ""];
  const holidayFor = (classroomId: string) => holidays.find((h) => !h.classroomId || h.classroomId === classroomId);
  const rows = lessons.map((l) => {
    const holiday = l.taken ? undefined : holidayFor(l.classroomId);
    return {
      mine: !!user.staff && l.teacherId === user.staff.teacherId,
      key: l.key,
      href: l.extra ? `/kurum/yoklama/al?session=${l.sessionId}` : `/kurum/yoklama/al?slot=${l.slotId}&date=${date}`,
      startTime: l.startTime,
      endTime: l.endTime,
      classroom: l.classroom,
      subject: l.subject,
      teacher: l.teacher,
      lessonType: l.lessonType,
      extra: l.extra,
      state: (l.taken ? "taken" : holiday ? "holiday" : "pending") as "taken" | "holiday" | "pending",
      detail: l.taken ? (l.absent ? `${l.absent} öğrenci gelmedi` : "hepsi geldi") : holiday ? holiday.title : `${l.total} öğrenci`,
    };
  });

  const taken = rows.filter((r) => r.state === "taken").length;
  const expected = rows.filter((r) => r.state !== "holiday").length;
  // Farklı öğrenci sayısı: birkaç derse gelmeyen öğrenci bir kez sayılır
  const absent = new Set(lessons.flatMap((l) => l.absentIds)).size;
  const longDate = fmtDay(date, { day: "numeric", month: "long", year: "numeric" });

  return (
    <div>
      <PageHeader
        title="Yoklama"
        sub={`${DAYS[dow]}, ${longDate}${date === today ? " (bugün)" : ""}`}
        actions={
          <>
            <ExtraLessonForm
              date={date}
              classrooms={classrooms.map((c) => ({ id: c.id, name: c.name }))}
              teachers={teachers.map((t) => ({ id: t.id, name: t.name }))}
              courses={courses.map((c) => ({ id: c.id, classroomId: c.classroomId, name: c.name, teacherId: c.teacherId }))}
            />
            <Link href="/kurum/raporlar" className="btn-secondary">Devamsızlık raporları</Link>
          </>
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <DateNav date={date} today={today} base="/kurum/yoklama" />
        {rows.length > 0 && (
          <p className="num text-[15px] text-lead">
            <b className="text-graphite">{taken}</b> / {expected} yoklama alındı
            {absent > 0 && <>, <span className="text-red-700">{absent} öğrenci gelmedi</span></>}
            {expected < rows.length && `, ${rows.length - expected} ders tatil`}
          </p>
        )}
      </div>

      {holidays.length > 0 && (
        <p className="mb-5 rounded-md border-l-[3px] border-red-700 bg-surface px-4 py-3 text-[15px]">
          Takvimde tatil: {holidays.map((h) => `${h.title}${h.classroom ? ` (${h.classroom.name})` : ""}`).join(", ")}.{" "}
          <Link href={`/kurum/takvim?view=month&month=${date.slice(0, 7)}`} className="font-semibold underline decoration-ink/40 underline-offset-4">Takvimde gör</Link>
        </p>
      )}

      {notices.length > 0 && <AbsenceNoticePanel key={date} date={date} today={today} institution={institution} rows={notices} />}

      {rows.length === 0 ? (
        (await listSlots(ownerId)).length === 0 ? (
          <FirstUse
            title="Yoklama ders programından gelir"
            steps={["Ders programını girin; her gün o günün dersleri burada listelenir.", "Derse tıklayıp gelmeyenleri işaretleyin.", "Öğretmenler kendi derslerinin yoklamasını telefondan da alır."]}
            actions={<Link href="/kurum/ders-programi" className="btn-primary">Ders programına git</Link>}
          >
            Programda henüz ders yok. Etüt veya özel ders için &quot;Ek ders ekle&quot; ile programsız da yoklama alabilirsiniz.
          </FirstUse>
        ) : (
          <Empty>Bu gün için programda ders yok. Etüt veya özel ders için &quot;Ek ders ekle&quot; ile yoklama alabilirsiniz.</Empty>
        )
      ) : (
        <>
          {/* Etüt mesulünün kendi dersleri üstte ayrıca */}
          {rows.some((r) => r.mine) && (
            <>
              <h2 className="mb-2 text-sm font-semibold text-lead">Derslerim</h2>
              <LessonDay lessons={rows.filter((r) => r.mine)} />
              <h2 className="mt-6 mb-2 text-sm font-semibold text-lead">Bütün dersler</h2>
            </>
          )}
          <LessonDay lessons={rows} />
        </>
      )}
    </div>
  );
}
