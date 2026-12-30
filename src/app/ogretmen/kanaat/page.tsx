import Link from "next/link";
import { hasCapability, requireStaff } from "@/modules/identity/server";
import { teacherTermComments } from "@/modules/reporting/server";
import TeacherCommentPanel from "@/modules/reporting/ui/term-report/TeacherCommentPanel";
import { Empty } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

type SP = Promise<{ term?: string; course?: string }>;

/** Öğretmenin kendi derslerindeki öğrenciler için dönem karnesi görüşünü yazdığı mobil uyumlu ekran. */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const me = await requireStaff();
  if (!await hasCapability(me.ownerId, "parentReports")) {
    return <Empty>Dönem kanaat görüşleri bu birimde kapalı.</Empty>;
  }
  const sp = await searchParams;
  const data = await teacherTermComments(me.ownerId, me.teacherId, sp.term, sp.course);
  if (!data.terms.length) {
    return <Empty>Aktif eğitim yılında henüz tanımlanmış bir dönem yok. Yöneticinizden dönem tarihlerini açmasını isteyin.</Empty>;
  }
  if (!data.courses.length || !data.term || !data.course || !data.sourceKey) {
    return <Empty>Size atanmış bir ders bulunmuyor.</Empty>;
  }
  const { term, course, sourceKey } = data;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-xl font-bold">Dönem kanaat görüşleri</h1>
        <p className="text-xs text-lead">Yazdığınız görüşler dönem karnesinde “{course.name} Öğretmeni Görüşü” olarak yer alır.</p>
      </div>

      {/* Ders seçimi */}
      <div className="flex flex-wrap gap-1.5">
        {data.courses.map((c) => (
          <Link
            key={c.id}
            href={`/ogretmen/kanaat?term=${term.id}&course=${c.id}`}
            aria-current={c.id === course.id ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ring-1 ring-rule ${
              c.id === course.id ? "bg-graphite text-surface ring-graphite" : "text-lead hover:text-graphite"
            }`}
          >
            {c.classroomName} · {c.name}
          </Link>
        ))}
      </div>

      {/* Dönem seçimi */}
      {data.terms.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {data.terms.map((t) => (
            <Link
              key={t.id}
              href={`/ogretmen/kanaat?term=${t.id}&course=${course.id}`}
              aria-current={t.id === term.id ? "page" : undefined}
              className={`rounded-md px-2.5 py-1 text-xs ring-1 ring-rule ${
                t.id === term.id ? "bg-paper font-semibold text-graphite" : "text-lead hover:text-graphite"
              }`}
            >
              {t.name}
            </Link>
          ))}
        </div>
      )}

      {data.students.length === 0 ? (
        <Empty>Bu derse kayıtlı öğrenci yok.</Empty>
      ) : (
        <TeacherCommentPanel
          key={`${term.id}:${course.id}`}
          termId={term.id}
          sourceKey={sourceKey}
          courseName={`${course.classroomName} · ${course.name}`}
          students={data.students}
        />
      )}
    </div>
  );
}
