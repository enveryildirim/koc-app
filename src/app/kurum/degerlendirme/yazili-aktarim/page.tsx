import Link from "next/link";
import { hasCapability, requireOwner } from "@/modules/identity/server";
import { writtenImportTemplate } from "@/modules/assessment/server";
import { listCourses } from "@/modules/schedule/server";
import WrittenResultImport from "@/modules/assessment/ui/WrittenResultImport";
import { Empty, PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

/**
 * Dışarıda yapılan yazılının (ör. Türkiye geneli tahriri imtihan) sonuçlarını Excel'den aktarma: ders seçilir, şablon
 * indirilir, doldurulan dosya önizlenip onaylanır; derste yeni bir yazılı değerlendirme açılır.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ course?: string }> }) {
  const ownerId = await requireOwner();
  const back = { href: "/kurum/degerlendirme", label: "Değerlendirmeler" };
  if (!await hasCapability(ownerId, "assessments")) {
    return <Empty>Değerlendirmeler bu birimde kapalı. <Link href="/kurum" className="underline">Özete dön</Link></Empty>;
  }
  const { course: courseId } = await searchParams;
  const courses = await listCourses(ownerId);
  const header = <PageHeader title="Yazılı sonuç aktarımı" back={back} sub="Dışarıda yapılan yazılının puanlarını Excel'den yeni bir yazılı olarak kaydedin." />;
  if (!courses.length) {
    return <>{header}<Empty>Önce bir sınıfa ders ekleyin. <Link href="/kurum/dersler" className="underline">Dersler</Link></Empty></>;
  }
  const course = courses.find((c) => c.id === courseId) ?? courses[0];
  const templateRows = await writtenImportTemplate(ownerId, course.id);
  return (
    <>
      {header}
      <form className="mb-4 flex flex-wrap items-end gap-2" method="get">
        <label className="label">Ders
          <select name="course" defaultValue={course.id} className="input mt-1 w-auto max-w-full">
            {courses.map((c) => <option key={c.id} value={c.id}>{c.classroomName} · {c.name}</option>)}
          </select>
        </label>
        <button className="btn-secondary">Seç</button>
      </form>
      <WrittenResultImport
        key={course.id}
        courseId={course.id}
        courseLabel={`${course.classroomName} grubunun`}
        templateRows={templateRows}
        fileName={`yazili-sonuclar-${course.classroomName}-${course.name}`}
      />
    </>
  );
}
