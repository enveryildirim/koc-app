import { fmtDate } from "../domain";
import { Emphasis } from "@/modules/question-bank/ui/QuestionView";

export type CoverSectionSummary = {
  name: string;
  count: number;
  startNo: number;
  endNo: number;
};

export type CoverStudent = {
  name: string;
  studentNo: string;
  className?: string;
};

export default function BookletCover({
  institutionName,
  examName,
  examDate,
  booklet,
  showBookletLetter,
  sections,
  student,
  notes,
  quote,
  signature,
  teacherCopy = false,
}: {
  institutionName?: string;
  examName: string;
  examDate: string | Date;
  booklet: string;
  showBookletLetter: boolean;
  sections: CoverSectionSummary[];
  student?: CoverStudent | null;
  notes: string;
  quote: string;
  signature: boolean;
  teacherCopy?: boolean;
}) {
  const total = sections.reduce((acc, s) => acc + s.count, 0);
  const noteLines = notes
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div className="booklet-a4-page mx-auto flex flex-col justify-between bg-white px-[16mm] py-[16mm] text-black shadow-sm ring-1 ring-rule print:shadow-none print:ring-0">
      <div>
        {teacherCopy && (
          <div className="mb-4 border-2 border-black py-1 text-center text-sm font-bold tracking-[0.2em] uppercase">
            ÖĞRETMEN NÜSHASI · CEVAPLI
          </div>
        )}

        {quote.trim() && (
          <blockquote className="mb-5 border-b border-black/30 pb-3 text-center text-sm leading-relaxed font-bold italic text-black">
            <span dir="auto" className="whitespace-pre-wrap"><Emphasis text={quote.trim()} /></span>
          </blockquote>
        )}

        <header className="flex items-start justify-between gap-4 border-b-2 border-black pb-4">
          <div className="min-w-0 flex-1">
            {institutionName && (
              <p className="text-xs font-semibold tracking-wider text-black/75 uppercase">{institutionName}</p>
            )}
            <h1 className="mt-1 text-2xl leading-tight font-bold">{examName}</h1>
            <p className="mt-1.5 text-sm text-black/80">
              {fmtDate(examDate)} · {total} soru
            </p>
          </div>
          {showBookletLetter && (
            <div className="flex w-24 shrink-0 flex-col items-center justify-center rounded border-2 border-black py-2">
              <span className="text-[10px] font-semibold tracking-widest uppercase">Kitapçık</span>
              <span className="mt-0.5 text-5xl leading-none font-bold">{booklet}</span>
            </div>
          )}
        </header>

        {/* Öğrenci bilgileri */}
        <section className="mt-6 rounded border border-black p-4">
          <h2 className="mb-3 text-xs font-bold tracking-wider uppercase">Öğrenci Bilgileri</h2>
          <div className="grid grid-cols-[auto_1fr] items-end gap-x-3 gap-y-3 text-sm">
            <span className="font-medium">Adı Soyadı:</span>
            <span className={student ? "border-b border-black/40 pb-0.5 font-semibold" : "border-b border-dotted border-black pb-0.5"}>
              {student?.name || "\u00A0"}
            </span>
            <span className="font-medium">Numara:</span>
            <span className={student ? "border-b border-black/40 pb-0.5 font-semibold" : "border-b border-dotted border-black pb-0.5"}>
              {student?.studentNo || "\u00A0"}
            </span>
            <span className="font-medium">Sınıf / Şube:</span>
            <span className={student?.className ? "border-b border-black/40 pb-0.5 font-semibold" : "border-b border-dotted border-black pb-0.5"}>
              {student?.className || "\u00A0"}
            </span>
          </div>
        </section>

        {/* Bölümler tablosu */}
        <section className="mt-6">
          <h2 className="mb-2 text-xs font-bold tracking-wider uppercase">Sınav İçeriği</h2>
          <table className="w-full border-collapse border border-black text-sm">
            <thead>
              <tr className="bg-black/5">
                <th className="border border-black px-3 py-1.5 text-left font-semibold">Bölüm / Ders</th>
                <th className="w-28 border border-black px-3 py-1.5 text-center font-semibold">Soru Aralığı</th>
                <th className="w-24 border border-black px-3 py-1.5 text-right font-semibold">Soru Sayısı</th>
              </tr>
            </thead>
            <tbody>
              {sections.map((s, i) => (
                <tr key={i}>
                  <td className="border border-black px-3 py-1.5">{s.name}</td>
                  <td className="border border-black px-3 py-1.5 text-center tabular-nums">
                    {s.count > 0 ? `${s.startNo}–${s.endNo}` : "—"}
                  </td>
                  <td className="border border-black px-3 py-1.5 text-right tabular-nums">{s.count}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td className="border border-black px-3 py-1.5" colSpan={2}>Toplam</td>
                <td className="border border-black px-3 py-1.5 text-right tabular-nums">{total}</td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* Adayların dikkatine */}
        {noteLines.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-2 text-xs font-bold tracking-wider uppercase">Adayların Dikkatine</h2>
            <ol className="list-decimal space-y-1.5 pl-5 text-[13px] leading-relaxed">
              {noteLines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
          </section>
        )}
      </div>

      {/* Alt bölüm: uyarı + imza */}
      <div className="pt-4">
        <div className="flex items-end justify-between gap-4 border-t-2 border-black pt-3">
          <p className="text-sm font-bold tracking-wide uppercase">
            Sınav başlamadan kitapçığı açmayınız.
          </p>
          {signature && (
            <div className="w-44 shrink-0 text-center">
              <div className="h-9 border-b border-dotted border-black" />
              <span className="mt-1 block text-[11px] text-black/75">Öğrenci İmzası</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
