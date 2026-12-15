import { notFound } from "next/navigation";
import { requireOwner } from "@/modules/identity/server";
import { bankSummary, findWrittenItem } from "@/modules/question-bank/server";
import { mergeGrades, mergeSubjectNames, mergeTopicSuggestions } from "@/modules/curriculum";
import { catalogNames } from "@/modules/catalog/server";
import { curriculumOutcomes, curriculumTopicNames } from "@/modules/curriculum/server";
import QuestionWriter from "@/modules/question-bank/ui/QuestionWriter";
import { PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

/** Yalnızca hazırlık ekranlarına dönülür (dış adrese ya da başka sayfaya yönlendirme yapılmaz). */
const RETURN_PATHS = ["/kurum/denemeler/kisisel"];
const safeReturn = (value?: string) =>
  typeof value === "string" && RETURN_PATHS.some((path) => value === path || value.startsWith(`${path}?`)) ? value : undefined;

/**
 * Soru yazma: `?mode=paste` yapıştır-böl kipinde açılır; `?id=` yazılan bir soruyu düzenler.
 * `?subject=` dersi önceden seçer; `?return=` (deneme hazırlığı) "Kaydet ve dön" ile oraya döner.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string; mode?: string; subject?: string; return?: string }> }) {
  const ownerId = await requireOwner();
  const sp = await searchParams;
  const returnTo = sp.id ? undefined : safeReturn(sp.return);
  const initialSubject = typeof sp.subject === "string" ? sp.subject.slice(0, 120) : undefined;
  const [summary, curTopics, cur, catalog, edit] = await Promise.all([
    bankSummary(ownerId),
    curriculumTopicNames(ownerId),
    curriculumOutcomes(ownerId),
    catalogNames(ownerId),
    sp.id ? findWrittenItem(ownerId, sp.id) : Promise.resolve(null),
  ]);
  if (sp.id && !edit) notFound();
  // Ders ve düzey seçenekleri ders kataloğundan (havuzda sorusu olan her ders / düzey de katalogdadır)
  const subjects = mergeSubjectNames(catalog.subjects, summary.subjects);
  const grades = mergeGrades(catalog.grades, summary.grades);

  return (
    <div>
      <PageHeader
        title={edit ? "Soruyu düzenle" : "Soru yaz"}
        sub={edit ? undefined : "Tek tek yazın ya da Word'deki soruları yapıştırıp bölün. PDF ya da fotoğraftan kesmek için Soru havuzu → Kaynaktan soru kes."}
        back={returnTo ? { href: returnTo, label: "Deneme hazırlığı" } : { href: "/kurum/soru-havuzu", label: "Soru havuzu" }}
      />
      <QuestionWriter subjects={subjects} topics={mergeTopicSuggestions(curTopics, summary.topics)} grades={grades} outcomes={cur} edit={edit}
        initialMode={sp.mode === "paste" ? "paste" : "single"} initialSubject={initialSubject} returnTo={returnTo} />
    </div>
  );
}
