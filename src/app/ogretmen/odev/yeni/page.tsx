import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hasCapability, requireStaff } from "@/modules/identity/server";
import { classroomsOf } from "@/modules/enrollment/server";
import { teachesSubject } from "@/modules/schedule/server";
import HomeworkForm from "@/modules/homework/ui/HomeworkForm";

export const dynamic = "force-dynamic";

/** Ödev ver (telefon): sınıf ve ders ders ekranından gelir. */
export default async function Page({ searchParams }: { searchParams: Promise<{ class?: string; subject?: string; back?: string }> }) {
  const me = await requireStaff();
  const { class: classId = "", subject = "", back } = await searchParams;
  const cls = (await classroomsOf(me.ownerId)).find((c) => c.id === classId);
  // Parametresiz açılış: boş 404 yerine Bugün ekranı (ödev, dersin ekranından açılır)
  if (!classId || !subject) redirect("/ogretmen");
  if (!cls) notFound();
  if (me.role === "TEACHER" && !(await teachesSubject(me.ownerId, me.teacherId, cls.id, subject))) notFound();
  const backHref = back?.startsWith("/ogretmen") ? back : "/ogretmen";
  const tasksOn = await hasCapability(me.ownerId, "performanceTasks");
  return (
    <div className="space-y-3">
      <div>
        <Link href={backHref} className="text-[13px] text-lead">‹ Derse dön</Link>
        <h1 className="font-display text-xl font-bold leading-tight">Ödev ver · {subject} · {cls.name}</h1>
      </div>
      <div className="card p-3.5">
        <HomeworkForm classrooms={[{ id: cls.id, name: cls.name }]} subjects={[subject]} initial={{ classroomId: cls.id, subject }} kinds={tasksOn ? ["HOMEWORK", "PERFORMANCE_TASK"] : undefined} />
      </div>
    </div>
  );
}
