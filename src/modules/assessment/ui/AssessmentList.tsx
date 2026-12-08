import { fmtDay } from "@/shared/date";
import Link from "next/link";
import { ASSESSMENT_TYPES, fmtPercent, percentTone } from "../index";

type Item = { id: string; date: string; title: string; type: string; course: string; classroom: string; scored: number; absent: number; avg: number | null; planTopic: string; trimmedAvg?: number | null; removed?: number };

const day = (d: string) => fmtDay(d, { day: "numeric", month: "short" });

/**
 * Değerlendirme listesi (telefon ve masaüstü): tarih, ders, sınıf, girilen sayı ve ortalama.
 * `trim`: uç değerler ayrılmış ortalama gösterilir (yönetici sayfasındaki düğme).
 */
export default function AssessmentList({ items, hrefBase, empty, trim = false, header }: {
  items: Item[];
  hrefBase: string;
  empty: string;
  trim?: boolean;
  header?: React.ReactNode;
}) {
  return (
    <div className="card overflow-hidden">
      {header}
      {items.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-lead">{empty}</p>
      ) : (
        <ul className="divide-y divide-rule/70">
          {items.map((a) => {
            const average = trim ? (a.trimmedAvg ?? a.avg) : a.avg;
            const removed = trim ? (a.removed ?? 0) : 0;
            return (
              <li key={a.id}>
                <Link href={`${hrefBase}/${a.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_1fr] gap-x-3 gap-y-0.5 px-4 py-3 hover:bg-paper focus-visible:-outline-offset-2 active:bg-paper sm:flex sm:items-center sm:px-5">
                  <span className="num col-start-2 row-start-2 text-right text-[13px] text-lead sm:w-12 sm:shrink-0 sm:text-left">{day(a.date)}</span>
                  <span className="col-start-1 row-span-2 row-start-1 min-w-0 sm:flex-1">
                    <span className="block font-medium wrap-anywhere sm:truncate">{a.title}</span>
                    <span className="block text-[13px] text-lead wrap-anywhere sm:truncate">
                      {ASSESSMENT_TYPES[a.type]?.short ?? a.type} · {a.course} · {a.classroom} · {a.scored} öğrenci puanlandı{a.absent ? `, ${a.absent} gelmedi` : ""}
                    </span>
                  </span>
                  <span className={`num col-start-2 row-start-1 shrink-0 text-right font-semibold ${percentTone(average)}`}>
                    {fmtPercent(average)}
                    {removed > 0 && <span className="block text-[11px] font-normal text-lead">{removed} ayrıldı</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
