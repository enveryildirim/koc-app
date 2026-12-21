import Link from "next/link";
import { redirect } from "next/navigation";
import { hasCapability, requireManager } from "@/modules/identity/server";
import { listAcademicYears } from "@/modules/enrollment/server";
import PeriodCourseImport from "@/modules/enrollment/ui/PeriodCourseImport";
import { Empty, PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

export default async function Page() {
  const ownerId = await requireManager();
  if (!await hasCapability(ownerId, "periodCourses")) return <Empty>Bu kurumda dönemlik ders aktarımı kapalı. <Link href="/kurum/ogrenciler" className="underline">Öğrencilere dön</Link></Empty>;
  // AÖL aktarımı açık birimde dönem dersleri yalnızca AÖL'den gelir (notes/aol-donem-akisi-plani.md, karar 2)
  if (await hasCapability(ownerId, "aolSync")) redirect("/kurum/ogrenciler/aol-aktarimi");
  const years = await listAcademicYears(ownerId);
  return (
    <>
      <PageHeader title="Dönemlik ders aktarımı" back={{ href: "/kurum/ogrenciler", label: "Öğrenciler" }} />
      {years.length ? <PeriodCourseImport years={years.map(({ id, year, active }) => ({ id, year, active }))} /> :
        <Empty>Aktarım için önce bir eğitim yılı açın. <Link href="/kurum/egitim-yillari" className="underline">Eğitim yılları</Link></Empty>}
    </>
  );
}
