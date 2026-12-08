import Link from "next/link";
import { redirect } from "next/navigation";
import { classroomsOf, listAcademicYears } from "@/modules/enrollment/server";
import AcademicYearLinks from "@/modules/enrollment/ui/AcademicYearLinks";
import { requireOwner } from "@/modules/identity/server";
import { listCourses, listSlots, listTeachers, scheduleClashes, syncCourses, type Clash } from "@/modules/schedule/server";
import { teacherSub } from "@/modules/schedule";
import { Empty, PageHeader, Tabs } from "@/shared/ui/kurum";
import ScheduleBoard from "@/modules/schedule/ui/ScheduleBoard";

export const dynamic = "force-dynamic";

type SP = Promise<{ view?: string; class?: string; teacher?: string; year?: string }>;

export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  const [sp, years] = await Promise.all([searchParams, listAcademicYears(ownerId)]);
  const selected = years.find((year) => year.id === sp.year) ?? years.find((year) => year.active);
  const academicYearId = selected?.id;
  const href = (params: Record<string, string> = {}) => `/kurum/ders-programi?${new URLSearchParams({ ...(academicYearId ? { year: academicYearId } : {}), ...params })}`;
  const yearLinks = <AcademicYearLinks years={years} selected={academicYearId} href={(year) => href({ year, view: sp.view ?? "class" })} />;
  // Eski adres: öğretmenler artık kendi menü maddesinde
  if (sp.view === "teachers") redirect("/kurum/personel");
  const tab = sp.view === "teacher" ? "teacher" : "class";

  await syncCourses(ownerId); // derse bağlanmamış eski program satırları
  const [classrooms, teachers, clashes, courses, allSlots] = await Promise.all([
    classroomsOf(ownerId, { academicYearId }),
    listTeachers(ownerId),
    scheduleClashes(ownerId, academicYearId),
    listCourses(ownerId, { academicYearId }),
    listSlots(ownerId, { academicYearId }),
  ]);
  // Haplarda ders sayısı ve varsayılan seçim için: sınıf / öğretmen başına haftalık ders
  const perClass = new Map<string, number>();
  const perTeacher = new Map<string, number>();
  for (const s of allSlots) {
    perClass.set(s.classroomId, (perClass.get(s.classroomId) ?? 0) + 1);
    perTeacher.set(s.teacherId, (perTeacher.get(s.teacherId) ?? 0) + 1);
  }

  const tabs = [
    { key: "class", label: "Sınıfa göre", href: href() },
    { key: "teacher", label: "Öğretmene göre", href: href({ view: "teacher" }) },
  ];

  const header = (
    <PageHeader
      title="Ders programı"
      sub="Haftalık zaman planı · derse tıklayarak düzenleyin"
      actions={<Link href="/kurum/yoklama" className="btn-secondary">Yoklama al</Link>}
    />
  );

  if (!classrooms.length) {
    return (
      <div>
        {header}
        {yearLinks}
        <Empty>Ders programı oluşturmak için önce <Link href={`/kurum/siniflar?new=1${academicYearId ? `&year=${academicYearId}` : ""}`} className="font-semibold text-brand-600">Sınıflar</Link> sayfasından sınıf ekleyin.</Empty>
      </div>
    );
  }

  // Seçim yoksa programında ders olan ilk sınıf / öğretmen açılır (boş bir sınıfla "program yok" izlenimi vermesin)
  const selClass = tab === "class" ? classrooms.find((c) => c.id === sp.class) ?? classrooms.find((c) => perClass.has(c.id)) ?? classrooms[0] : null;
  const selTeacher = tab === "teacher" ? teachers.find((t) => t.id === sp.teacher) ?? teachers.find((t) => perTeacher.has(t.id)) ?? teachers[0] : null;

  const slots = allSlots.filter((s) => (selClass ? s.classroomId === selClass.id : s.teacherId === selTeacher?.id));
  const weeklyMinutes = slots.reduce((s, x) => s + minutes(x.startTime, x.endTime), 0);

  const chips = tab === "class"
    ? classrooms.map((c) => ({ id: c.id, label: c.name, count: perClass.get(c.id) ?? 0, href: href({ class: c.id }), active: c.id === selClass?.id }))
    : teachers.map((t) => ({ id: t.id, label: `${t.name} · ${teacherSub(t)}`, count: perTeacher.get(t.id) ?? 0, href: href({ view: "teacher", teacher: t.id }), active: t.id === selTeacher?.id }));

  return (
    <div>
      {header}
      {yearLinks}
      <ClashList clashes={clashes} academicYearId={academicYearId} />
      <Tabs tabs={tabs} active={tab} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {chips.map((c) => (
          <Link
            key={c.id}
            href={c.href}
            aria-current={c.active ? "page" : undefined}
            className={`rounded-full px-3 py-1 text-sm font-medium ${c.active ? "bg-graphite text-surface" : "bg-surface text-lead ring-1 ring-rule hover:bg-paper"}`}
          >
            {c.label} <span className={`num ${c.active ? "opacity-75" : "text-lead"}`}>· {c.count}</span>
          </Link>
        ))}
        <span className="ml-auto text-sm text-lead">
          Haftalık {slots.length} ders · {(weeklyMinutes / 60).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} saat
        </span>
      </div>
      {tab === "teacher" && !teachers.length ? (
        <Empty>Henüz öğretmen yok. <Link href="/kurum/personel?new=1" className="font-semibold text-brand-600">Personel</Link> sayfasından ekleyin.</Empty>
      ) : (
        <ScheduleBoard
          view={tab}
          defaults={{ classroomId: selClass?.id, teacherId: selTeacher?.id }}
          classrooms={classrooms.map((c) => ({ id: c.id, name: c.name }))}
          courses={courses.map((c) => ({ id: c.id, classroomId: c.classroomId, name: c.name, kind: c.kind, teacherId: c.teacherId }))}
          teachers={teachers.map((t) => ({ id: t.id, name: t.name, branch: t.branch, role: t.role }))}
          clash={Object.fromEntries(
            clashes.flatMap((c) => c.slotIds.map((id) => [id, c.hard ? "hard" : "soft"] as const)).sort((a, b) => (a[1] === "hard" ? 1 : 0) - (b[1] === "hard" ? 1 : 0)),
          )}
          slots={slots.map((s) => ({
            id: s.id,
            classroomId: s.classroomId,
            classroomName: s.classroom.name,
            teacherId: s.teacherId,
            teacherName: s.teacher.name,
            courseId: s.courseId,
            subject: s.subject,
            lessonType: s.lessonType,
            dayOfWeek: s.dayOfWeek,
            startTime: s.startTime,
            endTime: s.endTime,
          }))}
        />
      )}
    </div>
  );
}

/** Programdaki çakışmalar: kesinler kırmızı, uyarılar sarı. Her satır çakışmanın görüldüğü sınıfın programına götürür. */
function ClashList({ clashes, academicYearId }: { clashes: Clash[]; academicYearId?: string }) {
  if (!clashes.length) return null;
  const hard = clashes.filter((c) => c.hard).length;
  const soft = clashes.length - hard;
  const title = [hard ? `${hard} çakışma` : null, soft ? `${soft} uyarı` : null].filter(Boolean).join(" · ");
  return (
    <details open={clashes.length <= 5} className={`mb-4 rounded-lg px-3.5 py-2.5 text-sm ring-1 ${hard ? "bg-red-50 ring-red-200" : "bg-amber-50 ring-amber-200"}`}>
      <summary className={`cursor-pointer font-semibold ${hard ? "text-red-800" : "text-amber-800"}`}>
        Programda {title}
      </summary>
      <ul className="mt-2 space-y-1">
        {clashes.map((c) => (
          <li key={c.message} className="flex gap-2">
            <span className={`mt-0.5 shrink-0 text-xs font-semibold ${c.hard ? "text-red-700" : "text-amber-700"}`}>{c.hard ? "Çakışma" : "Uyarı"}</span>
            <Link href={`/kurum/ders-programi?class=${c.classroomId}${academicYearId ? `&year=${academicYearId}` : ""}`} className="text-graphite hover:underline">{c.message}</Link>
          </li>
        ))}
      </ul>
      {hard > 0 && <p className="mt-2 text-[13px] text-lead">Çakışan dersler programda kırmızı çerçeveli. Derse tıklayıp saatini ya da öğretmenini değiştirin veya silin.</p>}
    </details>
  );
}

function minutes(a: string, b: string) {
  const [ah, am] = a.split(":").map(Number);
  const [bh, bm] = b.split(":").map(Number);
  return Math.max(0, bh * 60 + bm - (ah * 60 + am));
}
