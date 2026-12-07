import { EXAM_TYPES } from "../domain";
import type { BankExamBuilderState } from "./useBankExamBuilder";

/** Bölüm sekmeleri: soru sayılarıyla, serbest türde yeni bölüm ekleme. */
export default function BankExamSectionTabs({ b }: { b: BankExamBuilderState }) {
  const { secs, active, meta, total, selectSection, addSection } = b;
  return (
    <>
      <div className="mb-1 flex flex-wrap items-center gap-1">
        <span className="mr-1 text-[13px] font-semibold">Bölümler:</span>
        {secs.map((s, i) => {
          const full = s.target && s.items.length === s.target;
          return (
            <button
              key={i}
              onClick={() => selectSection(i)}
              aria-current={i === active ? "true" : undefined}
              className={`rounded-md px-3 py-1 text-[13.5px] ${i === active ? "bg-graphite font-semibold text-surface" : "text-lead ring-1 ring-rule hover:text-graphite"}`}
            >
              {s.name} <span className={`num font-normal ${i === active ? "" : full ? "text-emerald-700" : ""}`} title="Bu bölümdeki soru sayısı">({s.items.length}{s.target ? `/${s.target}` : ""} soru)</span>
            </button>
          );
        })}
        {meta.type === "SERBEST" && (
          <button className="rounded-md px-2 py-1 text-[13px] text-lead border border-dashed border-rule hover:text-graphite" onClick={addSection} title="Sınava ayrı bir test ekler (ör. Türkçe'nin yanına Matematik)">
            + Bölüm ekle
          </button>
        )}
        <span className="num ml-auto text-[13px] text-lead">Toplam {total} soru</span>
      </div>
      <p className="mb-3 text-xs text-lead">
        {meta.type === "SERBEST"
          ? "Bölüm, sınavdaki ayrı testtir (ör. Türkçe, Matematik): kitapçıkta kendi başlığıyla basılır, sonuçta neti ayrı hesaplanır. Tek dersin sınavında tek bölüm yeterli; konular (paragraf, sözcükte anlam…) bölüm değildir, sorudan kendiliğinden gelir."
          : `${EXAM_TYPES[meta.type].label} şablonunun testleri; her bölümün neti ayrı hesaplanır.`}
      </p>
    </>
  );
}
