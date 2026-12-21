import Link from "next/link";
import { aolLoginRoster, aolSyncStatus, listAcademicYears } from "@/modules/enrollment/server";
import { hasCapability, requireManager } from "@/modules/identity/server";
import { graduationSettings } from "@/modules/reporting/server";
import AolSync from "@/modules/enrollment/ui/AolSync";
import { Empty, PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

export default async function Page() {
  const ownerId = await requireManager();
  if (!await hasCapability(ownerId, "aolSync")) {
    return <Empty>Bu birimde AÖL sisteminden aktarım kapalı. <Link href="/kurum/ogrenciler" className="underline">Öğrencilere dön</Link></Empty>;
  }
  const [years, job, roster, graduation] = await Promise.all([listAcademicYears(ownerId), aolSyncStatus(ownerId), aolLoginRoster(ownerId), graduationSettings(ownerId)]);
  return (
    <>
      <PageHeader title="AÖL sisteminden aktarım" back={{ href: "/kurum/ogrenciler", label: "Öğrenciler" }}
        sub="Seçtiğiniz öğrencilerin dönem dersleri, puanları, kredileri ve sınav giriş belgeleri AÖL öğrenci sisteminden çekilir." />
      {years.length ? <AolSync years={years.map(({ id, year, active }) => ({ id, year, active }))} initial={job} roster={roster} graduationRequired={graduation.required} /> :
        <Empty>Aktarım için önce bir eğitim yılı açın. <Link href="/kurum/egitim-yillari" className="underline">Eğitim yılları</Link></Empty>}
    </>
  );
}
