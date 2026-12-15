import Link from "next/link";
import { priorCreditTemplate } from "@/modules/enrollment/server";
import OfficialResultImport from "@/modules/enrollment/ui/OfficialResultImport";
import { hasCapability, requireManager } from "@/modules/identity/server";
import { Empty, PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

/** Açık lise: öğrencilerin bizden önce kazandığı toplam kredinin Excel ile aktarımı. */
export default async function Page() {
  const ownerId = await requireManager();
  const back = { href: "/kurum/hazirlik?view=kredi", label: "Hazırlık" };
  if (!await hasCapability(ownerId, "periodCourses")) {
    return <Empty>Bu birimde dönemlik dersler kapalı. <Link href="/kurum" className="underline">Özete dön</Link></Empty>;
  }
  const templateRows = await priorCreditTemplate(ownerId);
  return (
    <>
      <PageHeader title="Önceki krediler" sub={`${templateRows.length} öğrenci`} back={back} />
      {templateRows.length ? (
        <OfficialResultImport kind="credit" templateRows={templateRows} fileName="onceki-krediler" doneHref={back.href} />
      ) : <Empty>Kurumda öğrenci yok. <Link href="/kurum/ogrenciler" className="underline">Öğrenciler</Link></Empty>}
    </>
  );
}
