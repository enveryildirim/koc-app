import Link from "next/link";
import QuestionView from "@/modules/question-bank/ui/QuestionView";
import FormSvg from "@/shared/omr/FormSvg";
import PrintButton from "@/shared/ui/PrintButton";
import { Empty, PageHeader } from "@/shared/ui/kurum";
import { fmtDate } from "../domain";
import { periodExamFormSpec } from "../form-code";
import type { periodExamPrint } from "../internal/period-exams";

export default function PeriodExamPrint({ exam, participants, questions, formVersion, include, studentId }: NonNullable<Awaited<ReturnType<typeof periodExamPrint>>> & {
  include: "booklet" | "form" | "both";
  studentId?: string;
}) {
  const base = `/kurum/denemeler/${exam.id}`;
  function href(value: "booklet" | "form" | "both") {
    return `${base}/kitapcik?${new URLSearchParams({ include: value, ...(studentId ? { student: studentId } : {}) })}`;
  }
  return (
    <div>
      <style>{`
        @page periodBooklet {
          size: A4;
          margin: 12mm 12mm 14mm;
          @top-left { content: ""; }
          @top-center { content: ""; }
          @top-right { content: ""; }
          @bottom-left { content: ""; }
          @bottom-center { content: "Sayfa " counter(page) " / " counter(pages); font-size: 9pt; color: #555; }
          @bottom-right { content: ""; }
        }
        @page periodOptical { size: A4; margin: 0; }
        @media print {
          .period-booklet { page: periodBooklet; }
          .period-form { page: periodOptical; }
          .period-booklet, .period-form { margin: 0 !important; padding: 0 !important; }
          .period-print-piece + .period-print-piece, .period-printed-student + .period-printed-student { break-before: page; }
        }
      `}</style>
      <div className="no-print">
        <PageHeader title={exam.name} sub={`Baskı önizlemesi · ${participants.length} öğrenci`}
          back={{ href: studentId ? `${base}?student=${studentId}#sonuc` : base, label: "Deneme" }}
          actions={!!participants.length && <PrintButton label="Yazdır" duplex={participants.length > 1 || include === "both"} />} />
        <nav className="mb-4 flex flex-wrap gap-2" aria-label="Basılacak belgeler">
          {([["both", "Kitapçık ve optik"], ["booklet", "Kitapçık"], ["form", "Optik form"]] as const).map(([value, label]) =>
            <Link key={value} className={include === value ? "btn-primary" : "btn-secondary"} aria-current={include === value ? "page" : undefined} href={href(value)}>{label}</Link>)}
        </nav>
      </div>
      {!participants.length && <Empty>Bu seçim için basılabilir kitapçık bulunamadı.</Empty>}
      {participants.map((p) => {
        let number = 0;
        return (
          <div className="period-printed-student mb-6 print:mb-0" key={p.studentId}>
            {include !== "form" && <article data-print-unit="flow" className="paper period-print-piece period-booklet mx-auto mb-3 max-w-[210mm] bg-white p-5 text-black print:mb-0">
              <header className="mb-4 border-b-2 border-black pb-3">
                <h2 className="text-xl font-bold">{exam.name}</h2>
                <p className="mt-1 text-sm">{p.studentName} · {p.studentNo} · {fmtDate(exam.date)}</p>
              </header>
              {p.assigned.map((section) => (
                <section key={section.subjectId} className="mb-4">
                  <h3 className="mb-3 border-b border-black pb-1 text-sm font-bold [break-after:avoid]">{section.name} · {section.count} soru</h3>
                  <div className="[column-gap:8mm] sm:columns-2 print:columns-2">
                    {section.items?.map((itemId) => {
                      const question = questions[itemId];
                      const questionNo = ++number;
                      const image = question?.hasImage ? `/api/org/exams/personalized/${exam.id}/images/${itemId}` : null;
                      return (
                        <div key={itemId} className="mb-4 flex gap-2 [break-inside:avoid]">
                          <b className="w-7 shrink-0 text-right text-sm">{questionNo}.</b>
                          <div className="min-w-0 flex-1">
                            {question?.content ? <QuestionView type={question.type} content={question.content} imageSrc={image} print optical narrow /> : image &&
                              // eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı sınav arşivi
                              <img className="block h-auto max-h-[105mm] max-w-full object-contain" src={image} alt={`${questionNo}. soru`} />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </article>}
            {include !== "booklet" && <div data-print-unit className="paper period-print-piece period-form mx-auto w-fit bg-white">
              <FormSvg info={periodExamFormSpec(exam, p, formVersion)} style={{ display: "block", width: "210mm", height: "297mm" }} />
            </div>}
          </div>
        );
      })}
    </div>
  );
}
