import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { examAnswerSimilarity } from "@/modules/exams/server";
import { Empty, td, th } from "@/shared/ui/kurum";
import ClassFilter from "./ClassFilter";
import type { Report, ReportRow } from "./types";

const number = new Intl.NumberFormat("tr-TR");
const decimal = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("tr-TR", { style: "percent", maximumFractionDigits: 1 });

function Student({ row }: { row: ReportRow }) {
  const source = row.source === "OMR" ? "Optik tarama" : row.source === "TXT" ? "Okuyucu dosyası" : "Elle giriş";
  return (
    <span className="min-w-0">
      <span className="block break-words font-semibold text-graphite">{row.name}</span>
      <span className="block text-xs leading-relaxed text-lead">{row.studentNo} · {row.className} · {row.booklet} kitapçığı · {source}</span>
    </span>
  );
}

function ReferenceFrequency({ count, total }: { count: number; total: number }) {
  return <span>{percent.format(count / total)} <span className="whitespace-nowrap text-lead">({count}/{total})</span></span>;
}

export default async function AnswerSimilarityTab({ ownerId, report, base, classId, page, studentNo }: {
  ownerId: string;
  report: Report;
  base: string;
  classId: string;
  page: number;
  studentNo: string;
}) {
  const classes = [...report.classAvg].map(([id, value]) => ({ id, name: value.name }))
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
  const rows = new Map(report.rows.map((row) => [row.id, row]));
  const student = studentNo ? report.rows.find((row) => row.studentNo === studentNo && (!classId || row.classId === classId)) : undefined;
  const result = studentNo && !student ? { status: "student-not-found" } as const
    : await examAnswerSimilarity(ownerId, report, { classId, page, studentResultId: student?.id });
  const params = new URLSearchParams({ tab: "similarity", ...(classId ? { class: classId } : {}) });
  const clearHref = `${base}?${params}`;
  if (studentNo) params.set("student", studentNo);
  const pageHref = (target: number) => `${base}?${new URLSearchParams([...params, ["page", String(target)]])}`;

  return (
    <section aria-label="Cevap benzerliği" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="max-w-[64ch]">
          <h2 className="card-title">Aynı yanlış cevapları incele</h2>
          <p className="mt-1 text-sm text-lead">Bir eşleşmeyi değerlendirirken optik formu, kitapçığı ve varsa salon bilgisini kontrol edin. Cevap benzerliği tek başına kopyayı kanıtlamaz.</p>
        </div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {classes.length > 1 && <ClassFilter base={base} tab="similarity" classes={classes} classId={classId} />}
        <form action={base} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="tab" value="similarity" />
          {classId && <input type="hidden" name="class" value={classId} />}
          <label className="grid gap-1 text-xs font-semibold text-lead">
            Öğrenci numarası
            <input name="student" defaultValue={studentNo} maxLength={40} className="input w-36" />
          </label>
          <button type="submit" className="btn-secondary">Karşılaştır</button>
          {studentNo && <Link href={clearHref} className="btn-secondary">Temizle</Link>}
        </form>
      </div>

      {result.status === "student-not-found" ? (
        <Empty>Bu öğrenci numarasıyla seçili kapsamda bir sınav sonucu bulunamadı.</Empty>
      ) : result.status === "too-few" ? (
        <Empty>Karşılaştırma için seçili kapsamda en az iki öğrencinin sonucu gerekli.</Empty>
      ) : result.status === "too-large" ? (
        <Empty>Bu kapsamda tüm çiftler tek seferde hesaplanamıyor. {classId || classes.length < 2 ? "Bir öğrenci numarası girerek karşılaştırın." : "Bir sınıf seçin veya bir öğrenci numarası girin."}</Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-y border-rule py-2.5 text-sm">
            <p><strong className="num">{number.format(result.total)}</strong> aynı yanlışı bulunan çift <span className="text-lead">/ {number.format(result.comparedPairs)} karşılaştırılan çift</span></p>
            {result.comparedPairs < result.candidatePairs && <p className="text-xs text-lead">{number.format(result.candidatePairs - result.comparedPairs)} çiftte karşılaştırılabilir cevap bulunamadı.</p>}
          </div>

          {result.unmapped.length > 0 && (
            <p className="rounded-lg border border-rule bg-mist/50 px-3 py-2 text-xs text-lead">
              Şu bölümlerde kitapçıklar arası doğrulanmış eşleme kullanılamadı. Geçerli anahtarı olan ve soru türü belirlenebilen cevaplar kendi kitapçığı içinde karşılaştırılır.
              {" "}{result.unmapped.map(({ section, booklet }) => `${section} (${booklet})`).join(", ")}
            </p>
          )}

          {result.total === 0 ? (
            <Empty>{result.comparedPairs ? "Karşılaştırılan çiftlerde aynı yanlış şık bulunamadı." : "Geçerli anahtarı ve ortak tek işaretli cevapları olan bir çift bulunamadı."}</Empty>
          ) : (
            <div className="card divide-y divide-rule">
              {result.pairs.map((pair) => {
                const first = rows.get(pair.firstId);
                const second = rows.get(pair.secondId);
                if (!first || !second) return null;
                return (
                  <details key={JSON.stringify([pair.firstId, pair.secondId])} className="group">
                    <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 focus-visible:outline-2 focus-visible:outline-brand-600 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,auto)_auto] [&::-webkit-details-marker]:hidden">
                      <span className="col-span-2 grid grid-cols-2 gap-3 sm:col-span-1"><Student row={first} /><Student row={second} /></span>
                      <span className="text-sm text-graphite">
                        <strong className="num">{pair.matchingWrong} / {pair.bothWrong}</strong> aynı yanlış
                        <span className="block text-xs text-lead">{pair.answered} ortak geçerli cevap</span>
                      </span>
                      <ChevronDown aria-hidden="true" className="size-4 text-lead group-open:rotate-180" />
                    </summary>
                    <div className="border-t border-rule bg-mist/30 px-4 pb-3 pt-2.5">
                      <p className="mb-2 text-sm text-lead">
                        {pair.referenceQuestions
                          ? <>Karşılaştırma verisi yeterli {pair.referenceQuestions} soruda <strong className="text-graphite">{pair.referenceMatches} aynı yanlış</strong> görüldü. Benzer başarı gruplarına göre beklenen sayı {decimal.format(pair.expected)}.</>
                          : "Bu çift için karşılaştırma verisi yetersiz. Aşağıda gözlenen eşleşmeler var."}
                      </p>
                      <div className="relative overflow-x-auto">
                        <table className="table-stack w-full text-left text-sm max-sm:table-fixed max-sm:text-xs max-sm:[&_td]:px-1.5 max-sm:[&_th]:px-1.5">
                          <caption className="sr-only">{first.name} ve {second.name} için eşleşen yanlış cevaplar</caption>
                          <colgroup><col className="max-sm:w-[30%]" /><col /><col /><col className="max-sm:w-[28%]" /></colgroup>
                          <thead className="border-b border-rule">
                            <tr>
                              <th scope="col" className={th}>Ders ve şık</th>
                              <th scope="col" className={`${th} [overflow-wrap:anywhere]`}>{first.name} ({first.booklet})</th>
                              <th scope="col" className={`${th} [overflow-wrap:anywhere]`}>{second.name} ({second.booklet})</th>
                              <th scope="col" className={th}>Benzer grupta şık oranı</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-rule/70">
                            {pair.matches.map((match, index) => (
                              <tr key={index}>
                                <td className={td}>
                                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span className="min-w-0 [overflow-wrap:anywhere]">{match.section}</span>
                                    <span className="inline-grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 font-semibold text-brand-700 max-sm:size-5">{match.option}</span>
                                  </span>
                                </td>
                                <td className={`${td} num`}>{match.firstQuestion}. soru</td>
                                <td className={`${td} num`}>{match.secondQuestion}. soru</td>
                                <td className={`${td} num [overflow-wrap:anywhere]`}>
                                  {!match.reference ? <span className="text-xs text-lead">Yetersiz veri</span>
                                    : match.reference.sameGroup ? <ReferenceFrequency {...match.reference.first} />
                                    : <span className="flex flex-col gap-1 text-xs">
                                      <span>{first.name} <ReferenceFrequency {...match.reference.first} /></span>
                                      <span>{second.name} <ReferenceFrequency {...match.reference.second} /></span>
                                    </span>}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>
          )}

          {result.pages > 1 && (
            <nav aria-label="Cevap benzerliği sayfaları" className="flex flex-wrap items-center justify-end gap-2">
              {result.page > 1 && <Link className="btn-secondary" href={pageHref(result.page - 1)} prefetch={false}>Önceki</Link>}
              <span className="num text-sm text-lead">{number.format(result.page)} / {number.format(result.pages)}</span>
              {result.page < result.pages && <Link className="btn-secondary" href={pageHref(result.page + 1)} prefetch={false}>Sonraki</Link>}
            </nav>
          )}

          <details className="text-xs leading-relaxed text-lead">
            <summary className="w-fit cursor-pointer font-semibold text-graphite">Karşılaştırma nasıl yapılır?</summary>
            <p className="mt-1 max-w-[88ch]">Referans, aynı bölümde benzer doğru oranına sahip diğer öğrencilerin yanlış şık dağılımıdır. Bir soruda her öğrenci için en az beş karşılaştırma cevabı aranır. Liste önce gözlenen ve beklenen eşleşme farkına göre, beklenti hesaplanamayan çiftlerde ise aynı yanlış sayısına göre sıralanır. Boş, çift işaretli, iptal ve doğru/yanlış türü bilinen sorular hesaba katılmaz. Kitapçıklar arası hesap şıkların aynı sırada olduğunu varsayar.</p>
          </details>
        </>
      )}
    </section>
  );
}
