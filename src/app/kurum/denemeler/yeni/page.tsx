import Link from "next/link";
import { requireOwner } from "@/modules/identity/server";
import { listExams, listPeriodExamDrafts } from "@/modules/exams/server";
import NewExam from "@/modules/exams/ui/NewExam";
import { listCourses } from "@/modules/schedule/server";
import { PageHeader } from "@/shared/ui/kurum";
import { experienceFor } from "../../_turler/sunucu";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ yontem?: string }> }) {
  const [ownerId, { yontem }] = await Promise.all([requireOwner(), searchParams]);

  if (yontem === "hazir") {
    const [courses, exams, { newExam }] = await Promise.all([listCourses(ownerId), listExams(ownerId), experienceFor(ownerId)]);
    return (
      <>
        <PageHeader title="Hazır deneme kaydet" back={{ href: "/kurum/denemeler/yeni", label: "Yeni deneme" }} />
        <div className="max-w-xl">
          <NewExam
            courses={courses.filter((c) => c.kind !== "STUDY").map((c) => ({ id: c.id, label: `${c.classroomName} · ${c.name}` }))}
            formats={exams.filter((e) => e.readerFormat).map((e) => ({ id: e.id, name: e.name }))}
            types={newExam.types}
          />
        </div>
      </>
    );
  }

  // Seçenekler birimin türünden ve açık yeteneklerinden gelir (app/kurum/_turler)
  const { newExam } = await experienceFor(ownerId);
  const { period, common: options } = newExam;
  const drafts = period ? await listPeriodExamDrafts(ownerId) : [];

  return (
    <>
      <PageHeader title={newExam.title} back={{ href: "/kurum/denemeler", label: "Denemeler" }} />
      {period && <div className="mb-4 max-w-3xl space-y-4">
        <Link href={period.href} className="card block p-4 hover:bg-paper">
          <span className="font-semibold">{period.label}</span>
          <p className="mt-1 text-sm text-lead">{period.description}</p>
        </Link>
        {drafts.length > 0 && <p className="text-sm"><Link href="/kurum/denemeler?status=draft&year=all" className="text-brand-700 underline underline-offset-2">Kayıtlı {drafts.length} taslağa devam et</Link></p>}
        {options.length > 0 && newExam.commonHeading && <h2 className="font-semibold">{newExam.commonHeading}</h2>}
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
