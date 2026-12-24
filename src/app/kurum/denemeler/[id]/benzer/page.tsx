import { notFound } from "next/navigation";
import { requireOwner } from "@/modules/identity/server";
import { practiceSuggestions } from "@/modules/exams/server";
import PracticePicker from "@/modules/exams/ui/PracticePicker";
import { Empty, PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

/**
 * Yanlış yapılan sorular ve havuzdan öneriler (benzer, aynı kazanım, aynı konu).
 * `?result=` tek öğrenci (karneden), `?class=` bir sınıf; ikisi de yoksa denemeye giren herkes.
 */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ result?: string; class?: string }> }) {
  const ownerId = await requireOwner();
  const { id } = await params;
  const sp = await searchParams;
  const data = await practiceSuggestions(ownerId, id, { resultId: sp.result, classId: sp.class });
  if (!data) notFound();
  const who = data.student ?? (data.students ? `${data.students} öğrenci` : "");
  const back = sp.result ? { href: `/kurum/denemeler/${id}/karne/${sp.result}`, label: "Karne" } : { href: `/kurum/denemeler/${id}`, label: data.exam.name };
  const baseName = `${data.exam.name}${data.student ? ` · ${data.student}` : ""}`;
  return (
    <div>
      <PageHeader
        title="Yanlışlardan çalışma kağıdı ve deneme"
        sub={`${data.exam.name}${who ? ` · ${who}` : ""}. Aynı soruları ya da havuzdaki benzer, aynı kazanım ve aynı konu sorularını seçip çalışma kağıdı, deneme ya da ikisini birden hazırlayın.`}
        back={back}
      />
      {!data.fromBank ? (
        <Empty>Bu deneme soru havuzundan kurulmadığı için hangi sorunun yanlış yapıldığı havuzla eşleştirilemiyor.</Empty>
      ) : !data.students ? (
        <Empty>Bu denemenin sonucu yok.</Empty>
      ) : !data.items.length ? (
        <Empty>Yanlış ya da boş bırakılan soru yok.</Empty>
      ) : (
        <PracticePicker data={data} baseName={baseName} />
      )}
    </div>
  );
}
