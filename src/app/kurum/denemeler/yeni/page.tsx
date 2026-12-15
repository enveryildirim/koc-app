import Link from "next/link";
import { periodExamPreparationEnabled, requireOwner } from "@/modules/identity/server";
import { listExams, listPeriodExamDrafts } from "@/modules/exams/server";
import NewExam from "@/modules/exams/ui/NewExam";
import { listCourses } from "@/modules/schedule/server";
import { PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ yontem?: string }> }) {
  const [ownerId, { yontem }] = await Promise.all([requireOwner(), searchParams]);

  if (yontem === "hazir") {
    const [courses, exams] = await Promise.all([listCourses(ownerId), listExams(ownerId)]);
    return (
      <>
        <PageHeader title="Hazır deneme kaydet" back={{ href: "/kurum/denemeler/yeni", label: "Yeni deneme" }} />
        <div className="max-w-xl">
          <NewExam
            courses={courses.filter((c) => c.kind !== "STUDY").map((c) => ({ id: c.id, label: `${c.classroomName} · ${c.name}` }))}
            formats={exams.filter((e) => e.readerFormat).map((e) => ({ id: e.id, name: e.name }))}
          />
        </div>
      </>
    );
  }

  const options = [
    { href: "/kurum/denemeler/yeni?yontem=hazir", label: "Hazır deneme kaydet", description: "Elinizdeki denemeyi kaydedin ve cevap anahtarını girin." },
    { href: "/kurum/denemeler/havuzdan", label: "Soru havuzundan oluştur", description: "Soruları seçin. Kitapçık ve cevap anahtarı otomatik hazırlansın." },
  ];
  const periodPreparation = await periodExamPreparationEnabled(ownerId);
  const drafts = periodPreparation ? await listPeriodExamDrafts(ownerId) : [];

  return (
    <>
      <PageHeader title="Yeni deneme" back={{ href: "/kurum/denemeler", label: "Denemeler" }} />
      {periodPreparation && <div className="mb-4 max-w-3xl space-y-4">
        <Link href="/kurum/denemeler/kisisel" className="card block p-4 hover:bg-paper">
          <span className="font-semibold">Dönem derslerinden deneme hazırla</span>
          <p className="mt-1 text-sm text-lead">Ders setlerini seçin. Her öğrenciye kendi dönem derslerinden kitapçık hazırlayın.</p>
        </Link>
        {drafts.length > 0 && <p className="text-sm"><Link href="/kurum/denemeler?status=draft&year=all" className="text-brand-700 underline underline-offset-2">Kayıtlı {drafts.length} taslağa devam et</Link></p>}
        <h2 className="font-semibold">Ortak deneme</h2>
      </div>}
      <ul className="grid max-w-3xl gap-3 sm:grid-cols-2">
        {options.map(({ href, label, description }) => (
          <li key={href}>
            <Link href={href} className="card block h-full p-4 underline-offset-4 hover:bg-paper hover:[&_span]:underline">
              <span className="block font-semibold text-graphite">{label}</span>
              <p className="mt-1 text-sm text-lead">{description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
