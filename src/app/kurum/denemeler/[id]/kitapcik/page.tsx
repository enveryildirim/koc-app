import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/modules/identity/server";
import { examFormSpec, keyFor } from "@/modules/exams";
import { bookletPrintState, type BookletPrintQuery } from "@/modules/exams/booklet-print";
import { bookletOf, examScanCode, examSolutionToken, findExam, periodExamPrint } from "@/modules/exams/server";
import PeriodExamPrint from "@/modules/exams/ui/PeriodExamPrint";
import BookletOption from "@/modules/exams/ui/BookletOption";
import BookletPrintButton from "@/modules/exams/ui/BookletPrintButton";
import { answerLabel } from "@/modules/question-bank";
import QuestionView from "@/modules/question-bank/ui/QuestionView";
import FormSvg from "@/shared/omr/FormSvg";
import FormStudentNo from "@/modules/exams/ui/FormStudentNo";
import { Empty } from "@/shared/ui/kurum";
import QrCode from "@/shared/ui/QrCode";
import { publicOrigin } from "@/shared/origin";

export const dynamic = "force-dynamic";

/**
 * Önizlemede tek belge gösterilir. Tekli baskı bu belgeyi, toplu baskı işaretli belgeleri basar.
 * Optik formun okuyucuya uygun kenar boşluksuz A4 ölçüsü korunur.
 */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<BookletPrintQuery & { student?: string; include?: string }> }) {
  const ownerId = await requireOwner();
  const { id } = await params;
  const sp = await searchParams;
  const exam = await findExam(ownerId, id);
  if (!exam) {
    const print = await periodExamPrint(ownerId, id, sp.student);
    if (!print) notFound();
    const include = sp.include === "booklet" || sp.include === "form" ? sp.include : "both";
    return <PeriodExamPrint {...print} studentId={sp.student} include={include} />;
  }

  const booklet = sp.k && (exam.letters as string[]).includes(sp.k) ? sp.k : "A";
  const worksheet = exam.purpose === "WORKSHEET";
  const sections = await bookletOf(ownerId, exam.secs, booklet);
  const hasItems = exam.secs.some((s) => s.items?.length);
  const questionCount = exam.secs.reduce((total, s) => total + s.count, 0);
  const missing = sections.reduce((n, s) => n + s.questions.filter((q) => !q).length, 0);
  const solvable = sections.some((s) => s.questions.some((q) => q?.explanation));
  const { cols, withForm, withKey, withSol, withQr, documents, preview, link } = bookletPrintState(
    { ...sp, k: booklet }, { worksheet, solvable, questionCount },
  );
  const qrUrl = withQr && hasItems ? `${await publicOrigin()}/cozum/${await examSolutionToken(ownerId, id)}${exam.letters.length > 1 ? `?k=${booklet}` : ""}` : null;
  const examHref = `/kurum/denemeler/${id}`;
  const sheet = "paper booklet booklet-document mx-auto bg-white px-[12mm] py-[12mm] text-black shadow-sm ring-1 ring-rule";
  const visibility = (document: typeof preview.id) => preview.id === document ? "" : "hidden";
  const choice = (active: boolean) => `rounded-md px-2.5 py-1.5 text-center text-[13px] ${active ? "bg-brand-50 font-semibold text-brand-700 ring-1 ring-inset ring-brand-300" : "text-lead ring-1 ring-inset ring-rule hover:text-graphite"}`;
  let n = 0;
  const keySection = (
    <article className={`${sheet} ${visibility("cevap")}`} data-booklet-document="cevap" data-bulk-print={withKey}>
      <h2 className="mb-3 bg-black px-2 py-1 text-sm font-bold text-white [print-color-adjust:exact]">Cevap anahtarı{exam.letters.length > 1 ? ` (${booklet} kitapçığı)` : ""}</h2>
      {worksheet ? (
        <WorksheetKey sections={sections} />
      ) : (() => {
        let k = 0;
        return exam.secs.map((sec, si) => {
          const key = keyFor(sec, booklet);
          return (
            <div key={si} className="mb-3">
              {exam.secs.length > 1 && <h3 className="mb-1 text-sm font-bold">{sec.name}</h3>}
              <div className="grid grid-cols-10 gap-x-3 gap-y-1 text-sm">
                {Array.from({ length: sec.count }, (_, i) => {
                  k++;
                  return <span key={i}><b>{k}.</b> {key[i]?.trim() || "—"}</span>;
                })}
              </div>
            </div>
          );
        });
      })()}
    </article>
  );

  // Çözümler: kitapçıktaki soru numarasıyla, yalnızca çözümü yazılmış sorular
  const solSection = (() => {
    let k = 0;
    const rows = sections.flatMap((s) => s.questions.map((q) => ({ no: ++k, text: q?.explanation ?? "" }))).filter((r) => r.text);
    return (
      <article className={`${sheet} ${visibility("cozum")}`} data-booklet-document="cozum" data-bulk-print={withSol}>
        <h2 className="mb-3 bg-black px-2 py-1 text-sm font-bold text-white [print-color-adjust:exact]">Çözümler{exam.letters.length > 1 ? ` (${booklet} kitapçığı)` : ""}</h2>
        <ol className="space-y-2 text-[13px]">
          {rows.map((r) => (
            <li key={r.no} className="flex gap-1.5" style={{ breakInside: "avoid" }}>
              <b className="w-6 shrink-0 text-right">{r.no}.</b>
              <span dir="auto" className="min-w-0 whitespace-pre-wrap">{r.text}</span>
            </li>
          ))}
        </ol>
      </article>
    );
  })();

  return (
    <div>
      <style>{`
        @page { size: A4; margin: 12mm 12mm 14mm; }
        @page omr { size: A4; margin: 0; }
        .omr-sheet { page: omr; }
        .booklet-document { width: 210mm; }
        @media screen {
          .booklet-stage { container-type: inline-size; }
          .booklet-document { min-height: 297mm; }
          @container (max-width: 818px) { .booklet-document { zoom: .8; } }
          @container (max-width: 660px) { .booklet-document { zoom: .62; } }
          @container (max-width: 518px) { .booklet-document { zoom: .48; } }
          @container (max-width: 406px) { .booklet-document { zoom: .4; } }
          @container (max-width: 344px) { .booklet-document { zoom: .34; } }
        }
        @media print {
          .booklet { width: auto; padding: 0 !important; box-shadow: none !important; }
          .omr-sheet { margin: 0 !important; box-shadow: none !important; }
          [data-booklet-document] { display: none !important; }
          :root:not([data-booklet-print]) [data-booklet-document][data-bulk-print="true"],
          :root[data-booklet-print="kitapcik"] [data-booklet-document="kitapcik"],
          :root[data-booklet-print="optik"] [data-booklet-document="optik"],
          :root[data-booklet-print="cevap"] [data-booklet-document="cevap"],
          :root[data-booklet-print="cozum"] [data-booklet-document="cozum"] { display: block !important; }
          :root:not([data-booklet-print]) [data-booklet-document][data-bulk-print="true"]:not([data-booklet-document="kitapcik"]) { break-before: page; }
        }
      `}</style>

      <header className="no-print mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-rule pb-4">
        <div className="min-w-0">
          <Link href={examHref} className="text-[13px] text-lead hover:text-graphite">‹ Sınava dön</Link>
          <h1 className="mt-1 break-words text-2xl leading-tight font-semibold">{exam.name}</h1>
          {hasItems && <p className="mt-1 text-sm text-lead">{questionCount} soru</p>}
        </div>
        {hasItems && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="max-w-80 text-[13px] text-lead" aria-live="polite">{documents.filter(({ bulk }) => bulk).map(({ label }) => label).join(" + ")}</p>
            <BookletPrintButton label="Toplu yazdır" />
          </div>
        )}
      </header>

      {!hasItems ? (
        <Empty>
          Bu deneme soru havuzundan kurulmadığı için kitapçığı yok. <Link href="/kurum/denemeler/havuzdan" className="font-semibold text-graphite underline">Havuzdan deneme oluşturun</Link>.
        </Empty>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_16.5rem] print:block">
          <aside className="no-print rounded-lg border border-rule bg-surface px-4 py-3 xl:sticky xl:top-4 xl:col-start-2 xl:row-start-1">
            <h2 className="mb-3 text-base font-semibold">Baskı ayarları</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
              <fieldset className="min-w-0">
                <legend className="label">Toplu yazdırmaya ekle</legend>
                <p className="mb-1 text-xs text-lead">{documents[0].label} her zaman dahil.</p>
                {!worksheet && <BookletOption label="Optik form" checked={withForm} href={link({ optik: withForm ? "0" : "1" })} />}
                <BookletOption label="Cevap anahtarı" checked={withKey} href={link({ cevap: withKey ? "0" : "1" })} />
                {solvable && <BookletOption label="Çözümler" checked={withSol} href={link({ cozum: withSol ? "0" : "1" })} />}
              </fieldset>
              <fieldset className="min-w-0">
                <legend className="label">Sayfa düzeni</legend>
                <div className="grid grid-cols-2 gap-1.5">
                  <Link href={link({ sutun: "1" })} scroll={false} aria-current={cols === 1 || undefined} className={choice(cols === 1)}>Tek sütun</Link>
                  <Link href={link({ sutun: "2" })} scroll={false} aria-current={cols === 2 || undefined} className={choice(cols === 2)}>İki sütun</Link>
                </div>
                {exam.letters.length > 1 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Kitapçık türü">
                    <span className="mr-1 text-xs text-lead">Kitapçık türü</span>
                    {exam.letters.map((letter) => (
                      <Link key={letter} href={link({ k: letter })} scroll={false} aria-current={booklet === letter || undefined} className={choice(booklet === letter)}>{letter}</Link>
                    ))}
                  </div>
                )}
              </fieldset>
              {!worksheet && (withForm || preview.id === "optik") && (
                <div className="border-t border-rule pt-2">
                  {exam.targetStudent ? <p className="text-xs text-lead">Öğrenci numarası optik formda hazır basılır.</p> : <FormStudentNo examId={id} on={exam.omrStudentNo !== false} label="Optik formda numara kodlama" />}
                </div>
              )}
              <div className="border-t border-rule pt-2">
                <BookletOption label="Kitapçığa çözüm QR’ı ekle" checked={withQr} href={link({ qr: withQr ? "0" : "1" })} />
                {withQr && <p className="ml-6 text-xs text-lead">{exam.solutionsOpen ? "Çözümler yayında." : "Çözümler henüz yayında değil."}</p>}
              </div>
            </div>
          </aside>
          <section className="min-w-0 xl:col-start-1 xl:row-start-1 print:block" aria-label="Baskı önizlemesi">
            <div className="no-print mb-2 flex flex-wrap items-center justify-between gap-2">
              <nav className="flex flex-wrap gap-1" aria-label="Önizleme belgesi">
                {documents.map(({ id, label }) => (
                  <Link key={id} href={link({ gorunum: id })} scroll={false} aria-current={preview.id === id ? "page" : undefined}
                    className={`rounded px-2 py-1.5 text-[13px] ${preview.id === id ? "bg-mist font-semibold text-graphite" : "text-lead hover:bg-paper hover:text-graphite"}`}>
                    {label}
                  </Link>
                ))}
              </nav>
              <div className="flex flex-wrap items-center gap-2">
                {preview.id === "cevap" && <Link href={`${examHref}?tab=key`} className="text-xs text-brand-700 hover:underline">Cevap anahtarını düzenle</Link>}
                <BookletPrintButton label={preview.printLabel} documentId={preview.id} />
              </div>
            </div>
            {missing > 0 && <p className="no-print mb-2 rounded bg-amber-50 px-3 py-1.5 text-sm text-amber-800">{missing} soru havuzdan silinmiş; yerlerinde boşluk var.</p>}
            <div className="booklet-stage overflow-x-auto rounded-lg bg-paper px-3 py-3 print:contents">
              <article className={`${sheet} ${visibility("kitapcik")}`} data-booklet-document="kitapcik" data-bulk-print="true">
                <header className="mb-4 flex items-stretch gap-4 border-b-2 border-black pb-3">
                  <div className="flex-1">
                    <h2 className="text-xl leading-tight font-bold">{exam.name}</h2>
                    <div className="mt-3 grid grid-cols-[auto_1fr_auto_8rem] items-end gap-x-2 text-sm">
                      <span>Adı Soyadı:</span>
                      <span className={exam.targetStudent ? "font-semibold" : "border-b border-dotted border-black"}>{exam.targetStudent?.name}</span>
                      <span>Numara:</span>
                      <span className={exam.targetStudent ? "font-semibold" : "border-b border-dotted border-black"}>{exam.targetStudent?.studentNo}</span>
                    </div>
                  </div>
                  {qrUrl && (
                    <div className="flex w-[22mm] flex-col items-center justify-center text-center">
                      <QrCode text={qrUrl} size="20mm" title="Çözümler" />
                      <span className="mt-0.5 text-[8px] leading-tight">{worksheet ? "Çözümler" : "Çözümler · sınavdan sonra"}</span>
                    </div>
                  )}
                  {exam.letters.length > 1 && (
                    <div className="flex w-20 flex-col items-center justify-center rounded border-2 border-black">
                      <span className="text-[10px] tracking-wide uppercase">Kitapçık</span>
                      <span className="text-4xl leading-none font-bold">{booklet}</span>
                    </div>
                  )}
                </header>

                {sections.map((s, si) => (
                  <section key={si} style={si ? { breakBefore: "page" } : undefined} className={si ? "mt-8 print:mt-0" : ""}>
                    <h2 className="mb-3 bg-black px-2 py-1 text-sm font-bold text-white [print-color-adjust:exact]">
                      {s.name} <span className="font-normal">({s.questions.length} soru)</span>
                    </h2>
                    <div style={{ columnCount: cols, columnGap: "8mm", columnRule: cols > 1 ? "1px solid #bbb" : undefined }}>
                      {s.questions.map((q, qi) => {
                        n++;
                        return (
                          <div key={qi} className="mb-5 flex gap-1.5" style={{ breakInside: "avoid" }}>
                            <b className="w-6 shrink-0 pt-0.5 text-right text-[13px]">{n}.</b>
                            {q?.content ? (
                              <div className="min-w-0 flex-1 text-[13px]">
                                <QuestionView type={q.type} content={q.content} imageSrc={q.hasImage ? `/api/org/question-bank/questions/${q.id}/image` : null} print optical={!worksheet} narrow={cols === 2} />
                              </div>
                            ) : q ? (
                              <div className="relative min-w-0 flex-1">
                                {/* eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı görsel */}
                                <img src={`/api/org/question-bank/questions/${q.id}/image`} alt={`${n}. soru`} className="block h-auto" style={{ width: q.widthMm ? `min(100%, ${q.widthMm}mm)` : "100%" }} />
                              </div>
                            ) : (
                              <div className="h-16 flex-1 border border-dashed border-black/40" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </article>
              {!worksheet && (
                <div className={`paper omr-sheet booklet-document mx-auto bg-white shadow-sm ring-1 ring-rule ${visibility("optik")}`} style={{ height: "297mm" }}
                  data-booklet-document="optik" data-bulk-print={withForm}>
                  <FormSvg info={examFormSpec(exam.name, exam.type, exam.secs, exam.letters, { studentNumber: exam.omrStudentNo, booklet, personal: exam.targetStudent ?? undefined, examCode: examScanCode(exam) })} style={{ width: "210mm", height: "297mm", display: "block" }} />
                </div>
              )}
              {keySection}
              {solvable && solSection}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

type KeySection = { name: string; questions: ({ type: string; answer: string } | null)[] };

/** Çalışma kağıdının anahtarı: her sorunun kendi cevabı (şık, Doğru/Yanlış, boşluklar, örnek cevap). */
function WorksheetKey({ sections }: { sections: KeySection[] }) {
  let k = 0;
  const all = sections.flatMap((s) => s.questions);
  const short = all.every((q) => !q || answerLabel(q.type, q.answer).length <= 8);
  return (
    <>
      {sections.map((s, si) => (
        <div key={si} className="mb-3">
          {sections.length > 1 && <h3 className="mb-1 text-sm font-bold">{s.name}</h3>}
          <ol className={short ? "grid grid-cols-6 gap-x-3 gap-y-1 text-sm" : "space-y-1 text-sm"}>
            {s.questions.map((q, i) => {
              k++;
              const a = q ? answerLabel(q.type, q.answer) : "";
              return (
                <li key={i} className="flex gap-1.5">
                  <b className="shrink-0">{k}.</b>
                  <span dir="auto" className="whitespace-pre-wrap">{a || "—"}</span>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </>
  );
}
