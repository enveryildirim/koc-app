import Link from "next/link";
import { currentPeriodScope, officialResultTemplate } from "@/modules/enrollment/server";
import OfficialResultImport from "@/modules/enrollment/ui/OfficialResultImport";
import { hasCapability, requireManager } from "@/modules/identity/server";
import { schoolYearLabel } from "@/modules/planning";
import { Empty, PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

/** Resmî dönem sınavı sonuçlarının Excel ile aktarımı (açık lise). `donem`: "<eğitim yılı id>:<dönem>". */
export default async function Page({ searchParams }: { searchParams: Promise<{ donem?: string }> }) {
  const ownerId = await requireManager();
  const back = { href: "/kurum/hazirlik?view=sonuclar", label: "Hazırlık" };
  if (!await hasCapability(ownerId, "periodCourses")) {
    return <Empty>Bu birimde dönemlik dersler kapalı. <Link href="/kurum" className="underline">Özete dön</Link></Empty>;
  }
  const { donem } = await searchParams;
  const { scope, scopes } = await currentPeriodScope(ownerId, donem);
  if (!scope) {
    return (
      <>
        <PageHeader title="Resmî sınav sonuçları" back={back} />
        <Empty>Önce bu dönemin derslerini aktarın. <Link href="/kurum/ogrenciler/donem-dersleri" className="underline">Dönemlik ders aktarımı</Link></Empty>
      </>
    );
  }
  const key = `${scope.academicYearId}:${scope.term}`;
  const templateRows = await officialResultTemplate(ownerId, scope.academicYearId, scope.term);
  return (
    <>
      <PageHeader title="Resmî sınav sonuçları" sub={`${schoolYearLabel(scope.year)} · ${scope.term}. dönem · ${templateRows.length} öğrenci–ders`} back={back} />
      {scopes.length > 1 && (
        <form action="/kurum/hazirlik/resmi-sonuclar" className="mb-4 flex flex-wrap items-end gap-2">
          <label className="label">Kayıt dönemi
            <select name="donem" className="input mt-1" defaultValue={key}>
              {scopes.map((s) => <option key={s.key} value={s.key}>{schoolYearLabel(s.year)} · {s.term}. dönem</option>)}
            </select>
          </label>
          <button className="btn-secondary">Göster</button>
        </form>
      )}
      <OfficialResultImport key={key} academicYearId={scope.academicYearId} term={scope.term} templateRows={templateRows}
        fileName={`resmi-sonuclar-${scope.year}-${scope.term}`} doneHref={`/kurum/hazirlik?view=sonuclar&donem=${encodeURIComponent(key)}`} />
    </>
  );
}
