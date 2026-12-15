import Link from "next/link";
import { classroomsOf, promotionPlacement } from "@/modules/enrollment/server";
import { academicYearLabel } from "@/modules/enrollment/academicYear";
import { hasCapability, isAccountOwner, requireOwner } from "@/modules/identity/server";
import { promotionList } from "@/modules/reporting/server";
import PromotionList from "@/modules/reporting/ui/promotion/PromotionList";
import PromotionPlacement from "@/modules/reporting/ui/promotion/PromotionPlacement";
import PromotionThresholdsForm from "@/modules/reporting/ui/promotion/PromotionThresholdsForm";
import { Empty, Kpi, PageHeader, Tabs } from "@/shared/ui/kurum";
import { ymd } from "@/shared/date";

export const dynamic = "force-dynamic";

/**
 * Seviye geçiş listesi: aktif yılın başından bugüne devam, şifâhî ortalaması ve ezberden geçer / kalır önerisi; etüt
 * mesulü kararı verir. Kararı verilmiş öğrenciler kurum yöneticisince yeni yılın gruplarına yerleştirilir.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const ownerId = await requireOwner();
  if (!await hasCapability(ownerId, "levelPromotion")) {
    return <Empty>Seviye geçişi bu birimde kapalı. <Link href="/kurum" className="underline">Özete dön</Link></Empty>;
  }
  const { class: classId } = await searchParams;
  const [classrooms, manager] = await Promise.all([classroomsOf(ownerId), isAccountOwner()]);
  const header = <PageHeader title="Seviye geçişi" sub="Yıl boyunca devam, şifâhî ve ezberden öneri; kararı etüt mesulü verir." />;
  if (!classrooms.length) {
    return <>{header}<Empty>Önce bir grup oluşturun. <Link href="/kurum/siniflar" className="underline">Gruplar</Link></Empty></>;
  }
  const classroom = classrooms.find((c) => c.id === classId) ?? classrooms[0];
  const list = await promotionList(ownerId, classroom.id, ymd());
  if (!list) {
    return <>{header}<Empty>Aktif eğitim yılı yok. <Link href="/kurum/egitim-yillari" className="underline">Eğitim yılları</Link></Empty></>;
  }
  const own = list.students.filter((s) => !s.guest);
  const decided = own.filter((s) => s.decision);
  const placement = manager && decided.length ? await promotionPlacement(ownerId, decided.map((s) => s.id)) : null;
  const proposed = new Map(placement?.students.map((s) => [s.id, s.classroomId]) ?? []);
  const t = list.thresholds;

  return (
    <div>
      {header}
      <Tabs tabs={classrooms.map((c) => ({ key: c.id, href: `/kurum/seviye-gecisi?class=${c.id}`, label: c.name }))} active={classroom.id} />
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi label="Geçer önerisi" value={own.filter((s) => s.suggestion === "PASS").length} hint={`${own.length} öğrenciden`} />
        <Kpi label="Kalır önerisi" value={own.filter((s) => s.suggestion === "REPEAT").length} />
        <Kpi label="Karar verilen" value={`${decided.length}/${own.length}`} />
      </div>
      <p className="mb-3 text-sm text-lead">
        {academicYearLabel(list.year.year)} eğitim yılı, yıl başından bugüne. Öneri eşikleri: devam en az %{t.minAttendance}, şifâhî ortalaması en az {t.minOral}, ezber en az %{t.minMemorization}.
      </p>
      {manager && (
        <details className="card mb-4 px-4 py-2.5">
          <summary className="cursor-pointer text-sm font-semibold">Öneri eşiklerini değiştir</summary>
          <div className="mt-3"><PromotionThresholdsForm initial={t} /></div>
        </details>
      )}
      {list.students.length === 0 ? <Empty>Bu grupta öğrenci yok.</Empty> : (
        <PromotionList key={`${classroom.id}:${t.minAttendance}:${t.minOral}:${t.minMemorization}`} rows={list.students} />
      )}

      {manager && decided.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-1 text-xl font-semibold">Yeni yıla yerleştirme</h2>
          {placement ? (
            <>
              <p className="mb-3 text-sm text-lead">
                Kararı verilen {decided.length} öğrenci {academicYearLabel(placement.target.year)} yılının gruplarına yerleştirilir. Kalan aynı adlı gruba, geçen bir üst seviyeye önerilir.
              </p>
              <PromotionPlacement
                key={decided.map((s) => `${s.id}:${s.decision}`).join(",")}
                targetId={placement.target.id}
                targetLabel={academicYearLabel(placement.target.year)}
                classrooms={placement.classrooms.map((c) => ({ id: c.id, name: c.name }))}
                rows={decided.map((s) => ({ id: s.id, name: s.name, decision: s.decision === "REPEAT" ? "REPEAT" : "PASS", classroomId: proposed.get(s.id) ?? null }))}
              />
            </>
          ) : (
            <p className="text-sm text-lead">
              Önce yeni eğitim yılını ve gruplarını açın; öğrenciler oraya yerleştirilir. <Link href="/kurum/egitim-yillari" className="underline">Eğitim yılları</Link>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
