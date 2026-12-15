import Link from "next/link";
import { activeAcademicYear, classroomsOf, listAcademicTerms, schoolRecordTemplate } from "@/modules/enrollment/server";
import SchoolRecordImport from "@/modules/enrollment/ui/school-records/SchoolRecordImport";
import { hasCapability, requireOwner } from "@/modules/identity/server";
import { Empty, PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

type SP = Promise<{ class?: string; term?: string; kind?: string }>;

/**
 * Okul notlarını ya da okul devamsızlığını Excel'den aktarma: sınıf ve dönem seçilir, şablon (girilmiş değerlerle)
 * indirilir, doldurulan dosya önizlenip onaylanır.
 */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  if (!await hasCapability(ownerId, "schoolRecords")) {
    return <Empty>Okul kayıtları bu birimde kapalı. <Link href="/kurum" className="underline">Özete dön</Link></Empty>;
  }
  const sp = await searchParams;
  const kind = sp.kind === "absences" ? "absences" : "grades";
  const [year, classrooms] = await Promise.all([activeAcademicYear(ownerId), classroomsOf(ownerId)]);
  const terms = year ? await listAcademicTerms(ownerId, year.id) : [];
  const classroom = classrooms.find((c) => c.id === sp.class) ?? classrooms[0];
  const term = terms.find((t) => t.id === sp.term) ?? terms[0];
  const back = kind === "absences"
    ? { href: `/kurum/okul-devamsizligi${classroom && term ? `?class=${classroom.id}&term=${term.id}` : ""}`, label: "Okul devamsızlığı" }
    : { href: `/kurum/okul-notlari${classroom && term ? `?class=${classroom.id}&term=${term.id}` : ""}`, label: "Okul notları" };
  const title = kind === "absences" ? "Okul devamsızlığı aktarımı" : "Okul notu aktarımı";
  const header = <PageHeader title={title} back={back} sub="Şablonu indirip doldurun; önizlemeden sonra onaylayınca kaydedilir." />;
  if (!classroom || !term) {
    return <>{header}<Empty>Önce eğitim yılının dönemlerini ve bir sınıf girin. <Link href="/kurum/egitim-yillari" className="underline">Eğitim yılları</Link></Empty></>;
  }
  const templateRows = await schoolRecordTemplate(ownerId, classroom.id, term.id, kind);
  return (
    <>
      {header}
      <form className="mb-4 flex flex-wrap items-end gap-2" method="get">
        <input type="hidden" name="kind" value={kind} />
        <label className="label">Sınıf
          <select name="class" defaultValue={classroom.id} className="input mt-1 w-auto max-w-full">
            {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="label">Dönem
          <select name="term" defaultValue={term.id} className="input mt-1 w-auto max-w-full">
            {terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <button className="btn-secondary">Seç</button>
      </form>
      <SchoolRecordImport
        key={`${kind}:${classroom.id}:${term.id}`}
        kind={kind}
        classroomId={classroom.id}
        termId={term.id}
        label={kind === "absences"
          ? `Şablonda ${classroom.name} öğrencileri var; ${term.name} için özürlü ve özürsüz gün sayısını yazın.`
          : `Şablonda ${classroom.name} öğrencilerinin her okul dersi için bir satır var; ${term.name} notlarını yazın.`}
        templateRows={templateRows}
        fileName={`${kind === "absences" ? "okul-devamsizligi" : "okul-notlari"}-${classroom.name}-${term.name}`}
      />
    </>
  );
}
