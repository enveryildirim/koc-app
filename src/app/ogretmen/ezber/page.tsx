import Link from "next/link";
import { hasCapability, requireStaff } from "@/modules/identity/server";
import { memorizationSheet } from "@/modules/homework/server";
import { classPlanItems } from "@/modules/planning/server";
import MemorizationSheet from "@/modules/homework/ui/MemorizationSheet";
import { ymd } from "@/shared/date";
import { staffCourses } from "../staff-courses";

export const dynamic = "force-dynamic";

/** Öğretmenin ezber çizelgesi: girdiği grupların, yalnızca kendi derslerindeki ezber parçaları. */
export default async function Page({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const me = await requireStaff();
  if (!await hasCapability(me.ownerId, "memorization")) {
    return <p className="card p-4 text-sm text-lead">Ezber çizelgesi bu birimde kapalı. <Link href="/ogretmen" className="underline">Bugün</Link></p>;
  }
  const { class: classId } = await searchParams;
  const courses = await staffCourses(me);
  const classes = [...new Map(courses.map((c) => [c.classroomId, c.classroomName])).entries()].map(([id, name]) => ({ id, name }));
  if (!classes.length) return <p className="card p-4 text-sm text-lead">Girdiğiniz bir ders yok.</p>;
  const classroom = classes.find((c) => c.id === classId) ?? classes[0];
  const subjects = [...new Set(courses.filter((c) => c.classroomId === classroom.id).map((c) => c.name))];
  const today = ymd();
  const [sheet, topics] = await Promise.all([
    memorizationSheet(me.ownerId, classroom.id, today, subjects),
    classPlanItems(me.ownerId, classroom.id, today),
  ]);
  return (
    <div className="space-y-3">
      <h1 className="font-display text-xl font-bold leading-tight">Ezber çizelgesi</h1>
      {classes.length > 1 && (
        <nav aria-label="Gruplar" className="flex flex-wrap gap-1.5">
          {classes.map((c) => (
            <Link
              key={c.id}
              href={`/ogretmen/ezber?class=${c.id}`}
              aria-current={c.id === classroom.id ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 text-sm ring-1 ring-rule ${c.id === classroom.id ? "bg-graphite font-semibold text-surface" : "text-lead"}`}
            >
              {c.name}
            </Link>
          ))}
        </nav>
      )}
      <MemorizationSheet
        key={`${classroom.id}:${sheet.parts.map((p) => p.id).join(",")}`}
        classroomId={classroom.id}
        parts={sheet.parts}
        students={sheet.students.map(({ id, name, studentNo, cells }) => ({ id, name, studentNo, cells }))}
        today={today}
        subjects={subjects}
        topics={topics.filter((t) => subjects.includes(t.subject))}
        detailBase="/ogretmen/odev/"
      />
    </div>
  );
}
