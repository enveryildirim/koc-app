import Link from "next/link";
import { classroomsOf } from "@/modules/enrollment/server";
import { hasCapability, requireOwner } from "@/modules/identity/server";
import { memorizationSheet } from "@/modules/homework/server";
import { classPlanItems } from "@/modules/planning/server";
import { listCourses } from "@/modules/schedule/server";
import MemorizationSheet from "@/modules/homework/ui/MemorizationSheet";
import { Empty, Kpi, PageHeader, Tabs } from "@/shared/ui/kurum";
import { ymd } from "@/shared/date";

export const dynamic = "force-dynamic";

/**
 * Ezber çizelgesi: seçili grubun ezber parçaları ve öğrenci durumları. Parça, "Ezber" türünde bir ödevdir; hoca hücreye
 * tıklayarak verdi / eksik / veremedi işaretler. Teslimi geçmiş, verilmemiş parça gecikmiş sayılır.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const ownerId = await requireOwner();
  if (!await hasCapability(ownerId, "memorization")) {
    return <Empty>Ezber çizelgesi bu birimde kapalı. <Link href="/kurum" className="underline">Özete dön</Link></Empty>;
  }
  const { class: classId } = await searchParams;
  const classrooms = await classroomsOf(ownerId);
  const header = <PageHeader title="Ezber çizelgesi" sub="Grubun ezber parçaları; hücreye tıklayarak verdi, eksik ya da veremedi işaretleyin." />;
  if (!classrooms.length) {
    return <>{header}<Empty>Önce bir grup oluşturun. <Link href="/kurum/siniflar" className="underline">Gruplar</Link></Empty></>;
  }
  const classroom = classrooms.find((c) => c.id === classId) ?? classrooms[0];
  const today = ymd();
  const [sheet, courses, topics] = await Promise.all([
    memorizationSheet(ownerId, classroom.id, today),
    listCourses(ownerId, { classroomId: classroom.id }),
    classPlanItems(ownerId, classroom.id, today),
  ]);
  const subjects = [...new Set(courses.map((c) => c.name))];
  // Teslimi geçmiş ve dinlenmiş (işaretlenmiş) parçalar; "dinlenmedi" orana girmez
  const cells = sheet.students.flatMap((s) => s.cells.filter((c, i) => sheet.parts[i].due < today && c !== "PENDING"));
  const rate = cells.length ? Math.round((cells.filter((c) => c === "DONE").length / cells.length) * 100) : null;
  const inDebt = sheet.students.filter((s) => s.debts > 0).length;

  return (
    <div>
      {header}
      <Tabs tabs={classrooms.map((c) => ({ key: c.id, href: `/kurum/ezber?class=${c.id}`, label: c.name }))} active={classroom.id} />
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi label="Parça" value={sheet.parts.length} />
        <Kpi label="Teslimi geçenlerde verme" value={rate === null ? "—" : `%${rate}`} />
        <Kpi label="Ezberi geciken öğrenci" value={sheet.students.length ? `${inDebt}/${sheet.students.length}` : "—"} />
      </div>
      {subjects.length === 0 ? (
        <Empty>Bu grubun dersi yok; parça eklemek için önce derslerini girin. <Link href="/kurum/dersler" className="underline">Dersler</Link></Empty>
      ) : (
        <MemorizationSheet
          key={`${classroom.id}:${sheet.parts.map((p) => p.id).join(",")}`}
          classroomId={classroom.id}
          parts={sheet.parts}
          students={sheet.students.map(({ id, name, studentNo, cells }) => ({ id, name, studentNo, cells }))}
          today={today}
          subjects={subjects}
          topics={topics}
          detailBase="/kurum/odevler/"
        />
      )}
    </div>
  );
}
