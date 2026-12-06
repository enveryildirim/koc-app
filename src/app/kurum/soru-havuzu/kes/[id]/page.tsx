import { notFound } from "next/navigation";
import { requireOwner } from "@/modules/identity/server";
import { bankSummary, findSource } from "@/modules/question-bank/server";
import { mergeGrades, mergeSubjectNames, mergeTopicSuggestions } from "@/modules/curriculum";
import { curriculumTopicNames } from "@/modules/curriculum/server";
import { catalogNames } from "@/modules/catalog/server";
import CropStudio from "@/modules/question-bank/ui/CropStudio";
import { PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const ownerId = await requireOwner();
  const source = await findSource(ownerId, (await params).id);
  if (!source) notFound();
  const [summary, curTopics, catalog] = await Promise.all([bankSummary(ownerId), curriculumTopicNames(ownerId), catalogNames(ownerId)]);
  // Ders ve düzey seçenekleri ders kataloğundan (soru yazma ekranıyla aynı)
  const subjects = mergeSubjectNames(catalog.subjects, summary.subjects);
  const grades = mergeGrades(catalog.grades, summary.grades);

  return (
    <div>
      <PageHeader title={source.name} sub="Soruları kutulayın, cevaplarını işaretleyin, havuza ekleyin." back={{ href: "/kurum/soru-havuzu/kaynaklar", label: "Kaynaktan soru kes" }} />
      <CropStudio
        source={{ id: source.id, name: source.name, kind: source.kind, files: source.files }}
        saved={source.cut}
        subjects={subjects}
        grades={grades}
        topics={mergeTopicSuggestions(curTopics, summary.topics)}
      />
    </div>
  );
}
