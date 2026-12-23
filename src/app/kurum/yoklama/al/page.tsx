import { fmtDay } from "@/shared/date";
import { notFound, redirect } from "next/navigation";
import { fullName } from "@/modules/enrollment";
import { LESSON_TYPES } from "@/modules/schedule";
import { requireOwner } from "@/modules/identity/server";
import { attendanceSheet } from "@/modules/schedule/server";
import { topicsForLesson } from "@/modules/planning/server";
import LessonTopics from "@/modules/planning/ui/LessonTopics";
import { PageHeader } from "@/shared/ui/kurum";
import AttendanceForm from "@/modules/schedule/ui/AttendanceForm";

export const dynamic = "force-dynamic";

type SP = Promise<{ slot?: string; date?: string; session?: string; followClass?: string; followScope?: string }>;

export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  const sp = await searchParams;
  // Parametresiz açılış (yer imi, eski bağlantı): boş 404 yerine yoklama listesi
  if (!sp.session && !(sp.slot && sp.date)) redirect("/kurum/yoklama");

  const sheet = sp.session
    ? await attendanceSheet(ownerId, { sessionId: sp.session })
    : sp.slot && sp.date
      ? await attendanceSheet(ownerId, { slotId: sp.slot, date: sp.date })
      : null;
  if (!sheet) notFound();
  /** API'ye gönderilecek ders kimliği */
  const target = sp.session ? { sessionId: sp.session } : { slotId: sp.slot };
  const { lesson: info, sessionId, extra, students, marks: initial } = sheet;
  const taken = Object.keys(initial).length > 0;
  const fromFollow = sp.followClass !== undefined || sp.followScope !== undefined;
  const followParams = new URLSearchParams();
  if (sp.followClass) followParams.set("class", sp.followClass);
  if (sp.followScope === "org") followParams.set("scope", "org");
  const backHref = fromFollow ? `/kurum/takip?${followParams}` : `/kurum/yoklama?date=${info.date}`;
  const topics = await topicsForLesson(ownerId, info.classroomId, info.subject, info.date);
  const dateLabel = fmtDay(info.date, { weekday: "long", day: "numeric", month: "long" });

  return (
    <div>
      <PageHeader
        back={{ href: backHref, label: fromFollow ? "Haftalık takibe dön" : "Günün dersleri" }}
        title={`${info.subject} · ${info.classroom}`}
        sub={`${dateLabel} · ${info.startTime}–${info.endTime} · ${info.teacher} · ${LESSON_TYPES[info.lessonType] ?? info.lessonType}${taken ? " · yoklama daha önce alınmış, güncelleyebilirsiniz" : ""}`}
      />
      <LessonTopics topics={topics} lesson={{ classroomId: info.classroomId, subject: info.subject, date: info.date, sessionId }} />
      <AttendanceForm
        students={students.map((s) => ({ id: s.id, no: s.studentNo, name: fullName(s) }))}
        initial={initial}
        initialLateMinutes={sheet.lateMinutes}
        target={target}
        date={info.date}
        backHref={backHref}
        deletable={extra && sessionId ? sessionId : undefined}
      />
    </div>
  );
}
