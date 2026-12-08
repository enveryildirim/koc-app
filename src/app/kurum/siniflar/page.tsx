import Link from "next/link";
import { classroomsOf, listAcademicYears } from "@/modules/enrollment/server";
import { academicYearLabel } from "@/modules/enrollment/academicYear";
import { requireOwner } from "@/modules/identity/server";
import { listCourses } from "@/modules/schedule/server";
import { listLevels } from "@/modules/catalog/server";
import { PageHeader } from "@/shared/ui/kurum";
import ClassManager from "@/modules/enrollment/ui/ClassManager";
import ArchiveList from "@/shared/ui/ArchiveList";

export const dynamic = "force-dynamic";

/** Sınıflar: liste, ekleme (yan panel, `?new=1`), silme. Sınıfa tıklayınca dersleri, üyeleri ve etüt mesulü. */
export default async function Page({ searchParams }: { searchParams: Promise<{ new?: string; year?: string }> }) {
  const ownerId = await requireOwner();
  const [{ new: adding, year }, years] = await Promise.all([searchParams, listAcademicYears(ownerId)]);
  const selected = years.find((y) => y.id === year) ?? years.find((y) => y.active);
  const yearParam = year && selected ? `year=${selected.id}&` : "";
  const openHref = `?${yearParam}new=1`;
  const [classes, courses, levels, archived] = await Promise.all([
    classroomsOf(ownerId, { academicYearId: selected?.id }), listCourses(ownerId, { academicYearId: selected?.id }),
    listLevels(ownerId), classroomsOf(ownerId, { archived: true, academicYearId: year ? selected?.id : undefined }),
  ]);
  const courseCount = (id: string) => courses.filter((c) => c.classroomId === id).length;
  return (
    <>
      <PageHeader
        title="Sınıflar"
        sub="Sınıfa tıklayarak derslerini, öğrencilerini ve etüt mesulünü düzenleyin."
        actions={<Link href={openHref} scroll={false} className="btn-primary">+ Yeni sınıf</Link>}
      />
      {years.length > 0 && (
        <nav aria-label="Sınıfların eğitim yılı" className="mb-3 flex flex-wrap items-center gap-2">
          {years.map((y) => <Link key={y.id} href={`?year=${y.id}`} aria-current={selected?.id === y.id ? "page" : undefined}
            className={selected?.id === y.id ? "btn-primary" : "btn-secondary"}>{academicYearLabel(y.year)}</Link>)}
        </nav>
      )}
      <ClassManager
        academicYearId={selected?.id}
        yearParam={year && selected ? selected.id : undefined}
        openHref={openHref}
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
