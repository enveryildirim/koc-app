import Link from "next/link";
import { classroomsOf } from "@/modules/enrollment/server";
import { requireOwner } from "@/modules/identity/server";
import { listCourses } from "@/modules/schedule/server";
import { listLevels } from "@/modules/catalog/server";
import { PageHeader } from "@/shared/ui/kurum";
import ClassManager from "@/modules/enrollment/ui/ClassManager";
import ArchiveList from "@/shared/ui/ArchiveList";

export const dynamic = "force-dynamic";

/** Sınıflar: liste, ekleme (yan panel, `?new=1`), silme. Sınıfa tıklayınca dersleri, üyeleri ve etüt mesulü. */
export default async function Page({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const ownerId = await requireOwner();
  const { new: adding } = await searchParams;
  const [classes, courses, levels, archived] = await Promise.all([classroomsOf(ownerId), listCourses(ownerId), listLevels(ownerId), classroomsOf(ownerId, { archived: true })]);
  const courseCount = (id: string) => courses.filter((c) => c.classroomId === id).length;
  return (
    <>
      <PageHeader
        title="Sınıflar"
        sub="Sınıfa tıklayarak derslerini, öğrencilerini ve etüt mesulünü düzenleyin."
        actions={<Link href="?new=1" scroll={false} className="btn-primary">+ Yeni sınıf</Link>}
      />
      <ClassManager
        open={adding === "1"}
        levels={levels.map((l) => l.name)}
        classes={classes.map((c) => ({
          id: c.id,
          name: c.name,
          level: c.level,
          students: c.studentCount,
          members: c.memberCount,
          courses: courseCount(c.id),
          mentor: c.mentor?.name ?? null,
        }))}
      />
      <ArchiveList
        restoreBase="/api/org/classes"
        note="Geçmişi (yoklama, ödev, plan, not) olduğu için silinmeyen sınıflar. Raporlarda görünmeye devam ederler."
        items={archived.map((c) => ({ id: c.id, name: c.name, archivedAt: (c.archivedAt ?? new Date()).toISOString() }))}
      />
    </>
  );
}
