import Link from "next/link";
import { notFound } from "next/navigation";
import { classroomsOf } from "@/modules/enrollment/server";
import { requireUser } from "@/modules/identity/server";
import { examFormSpec, keyFor } from "@/modules/exams";
import { bookletPrintState, type BookletPrintQuery } from "@/modules/exams/booklet-print";
import { bookletOf, examScanCode, examSolutionToken, findExam, lastExamQuote, periodExamPrint } from "@/modules/exams/server";
import PeriodExamPrint from "@/modules/exams/ui/PeriodExamPrint";
import BookletOption from "@/modules/exams/ui/BookletOption";
import BookletPrintButton from "@/modules/exams/ui/BookletPrintButton";
import BookletStudio from "@/modules/exams/ui/BookletStudio";
import type { BookletSection } from "@/modules/exams/ui/PaginatedBooklet";
import { answerLabel } from "@/modules/question-bank";
import FormSvg from "@/shared/omr/FormSvg";
import FormStudentNo from "@/modules/exams/ui/FormStudentNo";
import { Empty } from "@/shared/ui/kurum";
import DuplexOption from "@/shared/ui/DuplexOption";
import { publicOrigin } from "@/shared/origin";

export const dynamic = "force-dynamic";

/**
 * Önizlemede tek belge gösterilir. Tekli baskı bu belgeyi, toplu baskı işaretli belgeleri basar.
 * Kitapçık ve öğretmen nüshası sabit A4 çerçevelerine bölünür: ekranda görünen birebir basılır.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<BookletPrintQuery & { student?: string; include?: string }>;
}) {
  const user = await requireUser();
  const ownerId = user.id;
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
  const [sectionsRaw, suggestedQuote, classes] = await Promise.all([
    bookletOf(ownerId, exam.secs, booklet),
    exam.printSettingsParsed.quote.trim() ? Promise.resolve("") : lastExamQuote(ownerId, id),
    !worksheet && !exam.targetStudent ? classroomsOf(ownerId) : Promise.resolve([]),
  ]);

  const hasItems = exam.secs.some((s) => s.items?.length);
  const questionCount = exam.secs.reduce((total, s) => total + s.count, 0);
  const missing = sectionsRaw.reduce((n, s) => n + s.questions.filter((q) => !q).length, 0);
  const solvable = sectionsRaw.some((s) => s.questions.some((q) => q?.explanation));
  const { cols, withTeacher, withForm, withKey, withSol, withQr, documents, preview, link } = bookletPrintState(
    { ...sp, k: booklet },
    { worksheet, solvable, questionCount },
  );

  // Öğretmen nüshası için her sorunun doğru cevabını kitapçık anahtarından çöz
  const studioSections: BookletSection[] = sectionsRaw.map((sec, si) => {
    const key = keyFor(exam.secs[si], booklet);
    return {
      name: sec.name,
      questions: sec.questions.map((q, qi) =>
        q
          ? {
              id: q.id,
              widthMm: q.widthMm,
              type: q.type,
              content: q.content,
              hasImage: q.hasImage,
              answer: q.answer,
              resolvedAnswer: worksheet ? q.answer : key[qi]?.trim() || q.answer || "",
            }
          : null,
      ),
    };
  });

  const qrUrl =
    withQr && hasItems
      ? `${await publicOrigin()}/cozum/${await examSolutionToken(ownerId, id)}${exam.letters.length > 1 ? `?k=${booklet}` : ""}`
      : null;
  const examHref = `/kurum/denemeler/${id}`;
  const sheet = "paper booklet booklet-flow-doc booklet-document mx-auto bg-white px-[12mm] py-[12mm] text-black shadow-sm ring-1 ring-rule";
  const visibility = (document: typeof preview.id) => (preview.id === document ? "" : "hidden");
  const choice = (active: boolean) =>
    `rounded-md px-2.5 py-1.5 text-center text-[13px] ${
      active
        ? "bg-brand-50 font-semibold text-brand-700 ring-1 ring-inset ring-brand-300"
        : "text-lead ring-1 ring-inset ring-rule hover:text-graphite"
    }`;

  const keySection = (
    <article key="cevap" className={`${sheet} ${visibility("cevap")}`} data-print-unit="flow" data-booklet-document="cevap" data-bulk-print={withKey}>
      <h2 className="mb-3 bg-black px-2 py-1 text-sm font-bold text-white [print-color-adjust:exact]">
        {exam.name} · Cevap anahtarı{exam.letters.length > 1 ? ` (${booklet} kitapçığı)` : ""}
      </h2>
      {worksheet ? (
        <WorksheetKey sections={sectionsRaw} />
      ) : (
        (() => {
          let k = 0;
          return exam.secs.map((sec, si) => {
            const key = keyFor(sec, booklet);
            return (
              <div key={si} className="mb-3">
                {exam.secs.length > 1 && <h3 className="mb-1 text-sm font-bold">{sec.name}</h3>}
                <div className="grid grid-cols-10 gap-x-3 gap-y-1 text-sm">
                  {Array.from({ length: sec.count }, (_, i) => {
                    k++;
                    return (
                      <span key={i}>
                        <b>{k}.</b> {key[i]?.trim() || "—"}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          });
        })()
      )}
    </article>
  );

  const solSection = (() => {
    let k = 0;
    const rows = sectionsRaw
      .flatMap((s) => s.questions.map((q) => ({ no: ++k, text: q?.explanation ?? "" })))
      .filter((r) => r.text);
    return (
      <article key="cozum" className={`${sheet} ${visibility("cozum")}`} data-print-unit="flow" data-booklet-document="cozum" data-bulk-print={withSol}>
        <h2 className="mb-3 bg-black px-2 py-1 text-sm font-bold text-white [print-color-adjust:exact]">
          Çözümler{exam.letters.length > 1 ? ` (${booklet} kitapçığı)` : ""}
        </h2>
        <ol className="space-y-2 text-[13px]">
          {rows.map((r) => (
            <li key={r.no} className="flex gap-1.5" style={{ breakInside: "avoid" }}>
              <b className="w-6 shrink-0 text-right">{r.no}.</b>
              <span dir="auto" className="min-w-0 whitespace-pre-wrap">
                {r.text}
              </span>
            </li>
          ))}
        </ol>
      </article>
    );
  })();

  const optikSection = !worksheet ? (
    <div
      key="optik"
      className={`paper omr-sheet booklet-document mx-auto bg-white shadow-sm ring-1 ring-rule ${visibility("optik")}`}
      style={{ height: "297mm" }}
      data-print-unit
      data-booklet-document="optik"
      data-bulk-print={withForm}
    >
      <FormSvg
        info={examFormSpec(exam.name, exam.type, exam.secs, exam.letters, {
          studentNumber: exam.omrStudentNo,
          booklet,
          personal: exam.targetStudent ?? undefined,
          examCode: examScanCode(exam),
        })}
        style={{ width: "210mm", height: "297mm", display: "block" }}
      />
    </div>
  ) : undefined;

  return (
    <div>
      <style>{`
        @page { size: A4; margin: 0; }
        @page flowDoc {
          size: A4;
          margin: 12mm 12mm 14mm;
          @top-left { content: ""; }
          @top-center { content: ""; }
          @top-right { content: ""; }
          @bottom-left { content: ""; }
          @bottom-center { content: "Sayfa " counter(page) " / " counter(pages); font-size: 9pt; color: #555; }
          @bottom-right { content: ""; }
        }
        @page omr { size: A4; margin: 0; }
        .booklet-flow-doc { page: flowDoc; }
        .omr-sheet { page: omr; }
        .booklet-document { width: 210mm; }
        .booklet-a4-page { width: 210mm; height: 297mm; box-sizing: border-box; }
        @media screen {
          .booklet-stage { container-type: inline-size; }
          .booklet-document { min-height: 297mm; }
          @container (max-width: 818px) { .booklet-document, .booklet-document-wrap { zoom: .8; } }
          @container (max-width: 660px) { .booklet-document, .booklet-document-wrap { zoom: .62; } }
          @container (max-width: 518px) { .booklet-document, .booklet-document-wrap { zoom: .48; } }
          @container (max-width: 406px) { .booklet-document, .booklet-document-wrap { zoom: .4; } }
          @container (max-width: 344px) { .booklet-document, .booklet-document-wrap { zoom: .34; } }
        }
        @media print {
          .booklet { width: auto; padding: 0 !important; box-shadow: none !important; }
          .booklet-a4-page { margin: 0 !important; box-shadow: none !important; break-after: page; page-break-after: always; }
          .booklet-a4-page:last-child { break-after: auto; page-break-after: auto; }
          .omr-sheet { margin: 0 !important; box-shadow: none !important; }
          [data-booklet-document] { display: none !important; }
          :root:not([data-booklet-print]) [data-booklet-document][data-bulk-print="true"],
          :root[data-booklet-print="kitapcik"] [data-booklet-document="kitapcik"],
          :root[data-booklet-print="ogretmen"] [data-booklet-document="ogretmen"],
          :root[data-booklet-print="optik"] [data-booklet-document="optik"],
          :root[data-booklet-print="cevap"] [data-booklet-document="cevap"],
          :root[data-booklet-print="cozum"] [data-booklet-document="cozum"] { display: block !important; }
          :root:not([data-booklet-print]) [data-booklet-document][data-bulk-print="true"]:not([data-booklet-document="kitapcik"]) { break-before: page; }
        }
      `}</style>

      <header className="no-print mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-rule pb-4">
        <div className="min-w-0">
          <Link href={examHref} className="text-[13px] text-lead hover:text-graphite">
            ‹ Sınava dön
          </Link>
          <h1 className="mt-1 break-words text-2xl leading-tight font-semibold">{exam.name}</h1>
          {hasItems && <p className="mt-1 text-sm text-lead">{questionCount} soru</p>}
        </div>
        {hasItems && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="max-w-80 text-[13px] text-lead" aria-live="polite">
              {documents
                .filter(({ bulk }) => bulk)
                .map(({ label }) => label)
                .join(" + ")}
            </p>
            {documents.filter(({ bulk }) => bulk).length > 1 && <DuplexOption />}
            <BookletPrintButton label="Toplu yazdır" />
          </div>
        )}
      </header>

      {!hasItems && sp.gorunum === "cevap" ? (
        <div className="space-y-3 print:block">
          <div className="no-print flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {exam.letters.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Kitapçık türü">
                  <span className="mr-1 text-xs text-lead">Kitapçık türü</span>
                  {exam.letters.map((letter) => (
                    <Link
                      key={letter}
                      href={link({ k: letter, gorunum: "cevap" })}
                      scroll={false}
                      aria-current={booklet === letter || undefined}
                      className={choice(booklet === letter)}
                    >
                      {letter}
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`${examHref}?tab=key`} className="text-xs text-brand-700 hover:underline">
                Cevap anahtarını düzenle
              </Link>
              <BookletPrintButton label="Cevap anahtarını yazdır" documentId="cevap" />
            </div>
          </div>
          <div className="booklet-stage overflow-x-auto rounded-lg bg-paper px-3 py-3 print:contents">{keySection}</div>
        </div>
      ) : !hasItems ? (
        <Empty>
          Bu deneme soru havuzundan kurulmadığı için kitapçığı yok.{" "}
          <Link href="/kurum/denemeler/havuzdan" className="font-semibold text-graphite underline">
            Havuzdan deneme oluşturun
          </Link>
          .
        </Empty>
      ) : (
        <BookletStudio
          examId={id}
          examHref={examHref}
          institutionName={user.name}
          examName={exam.name}
          examDate={exam.date.toISOString()}
          booklet={booklet}
          showBookletLetter={exam.letters.length > 1}
          worksheet={worksheet}
          cols={cols}
          initialSettings={exam.printSettingsParsed}
          suggestedQuote={suggestedQuote}
          sections={studioSections}
          qrUrl={qrUrl}
          student={exam.targetStudent ? { name: exam.targetStudent.name, studentNo: exam.targetStudent.studentNo, className: exam.targetStudent.className } : null}
          documents={documents.map((d) => ({ ...d, href: link({ gorunum: d.id }) }))}
          previewId={preview.id}
          withTeacher={withTeacher}
          missing={missing}
          hasClasses={classes.length > 0}
          extraSidebarTop={
            <>
              <fieldset key="bulk" className="min-w-0">
                <legend className="label">Toplu yazdırmaya ekle</legend>
                <p className="mb-1 text-xs text-lead">{documents[0].label} her zaman dahil.</p>
                <BookletOption label="Öğretmen nüshası" checked={withTeacher} href={link({ ogretmen: withTeacher ? "0" : "1" })} />
                {!worksheet && <BookletOption label="Optik form" checked={withForm} href={link({ optik: withForm ? "0" : "1" })} />}
                <BookletOption label="Cevap anahtarı" checked={withKey} href={link({ cevap: withKey ? "0" : "1" })} />
                {solvable && <BookletOption label="Çözümler" checked={withSol} href={link({ cozum: withSol ? "0" : "1" })} />}
              </fieldset>
              <fieldset key="layout" className="min-w-0">
                <legend className="label">Sayfa düzeni</legend>
                <div className="grid grid-cols-2 gap-1.5">
                  <Link href={link({ sutun: "1" })} scroll={false} aria-current={cols === 1 || undefined} className={choice(cols === 1)}>
                    Tek sütun
                  </Link>
                  <Link href={link({ sutun: "2" })} scroll={false} aria-current={cols === 2 || undefined} className={choice(cols === 2)}>
                    İki sütun
                  </Link>
                </div>
                {exam.letters.length > 1 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Kitapçık türü">
                    <span className="mr-1 text-xs text-lead">Kitapçık türü</span>
                    {exam.letters.map((letter) => (
                      <Link
                        key={letter}
                        href={link({ k: letter })}
                        scroll={false}
                        aria-current={booklet === letter || undefined}
                        className={choice(booklet === letter)}
                      >
                        {letter}
                      </Link>
                    ))}
                  </div>
                )}
              </fieldset>
            </>
          }
          extraSidebarBottom={
            <>
              {!worksheet && (withForm || preview.id === "optik") && (
                <div key="omr-no" className="border-t border-rule pt-2">
                  {exam.targetStudent ? (
                    <p className="text-xs text-lead">Öğrenci numarası optik formda hazır basılır.</p>
                  ) : (
                    <FormStudentNo examId={id} on={exam.omrStudentNo !== false} label="Optik formda numara kodlama" />
                  )}
                </div>
              )}
              <div key="sol-qr" className="border-t border-rule pt-2">
                <BookletOption label="Kitapçığa çözüm QR’ı ekle" checked={withQr} href={link({ qr: withQr ? "0" : "1" })} />
                {withQr && <p className="ml-6 text-xs text-lead">{exam.solutionsOpen ? "Çözümler yayında." : "Çözümler henüz yayında değil."}</p>}
              </div>
            </>
          }
          optikNode={optikSection}
          keyNode={keySection}
          solNode={solvable ? solSection : undefined}
        />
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
                  <span dir="auto" className="whitespace-pre-wrap">
                    {a || "—"}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </>
  );
}
