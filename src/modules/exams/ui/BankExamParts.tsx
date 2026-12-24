import { useEffect, useRef, useState } from "react";
import { SIMILAR_KINDS, type SimilarKind } from "@/modules/question-bank";
import QuestionView from "@/modules/question-bank/ui/QuestionView";
import { IMG, type Item } from "./bankExam";

/** Soru önizlemesi: kesilmiş soruda görsel, yazılanda küçük metin görünümü. */
export function Thumb({ q, className, card = false }: { q: Item; className: string; card?: boolean }) {
  if (q.content)
    return (
      <div className={`overflow-hidden text-left text-graphite ${className}`}>
        <QuestionView type={q.type} content={q.content} imageSrc={q.hasImage ? IMG(q.id) : null} compact card={card} />
      </div>
    );
  // eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı görsel
  return <img src={IMG(q.id)} alt="" loading="lazy" className={`bg-white object-contain ${className}`} />;
}

/**
 * Havuzun geniş görünümünde soru: okunur yazı, kesilmiş soruda küçültülmemiş görsel. Tıklayınca büyük açılır.
 * Çok uzun soru kısaltılır; sığmayan soruda "Devamını göster" çıkar.
 */
export function ReadableQuestion({ q, onOpen }: { q: Item; onOpen: () => void }) {
  const box = useRef<HTMLButtonElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (full || !box.current || !inner.current) return;
    const outer = box.current;
    // Görsel sonradan yüklenince ve sütun genişliği değişince yeniden ölçülür
    const seen = new ResizeObserver(() => setOverflows(outer.scrollHeight > outer.clientHeight + 1));
    seen.observe(inner.current);
    return () => seen.disconnect();
  }, [full]);
  return (
    <>
      <button ref={box} type="button" aria-haspopup="dialog" title="Soruyu büyüt" onClick={onOpen} className={`block w-full cursor-zoom-in overflow-hidden bg-surface text-left text-graphite ${full ? "" : "max-h-[28rem]"}`}>
        <span ref={inner} className="block p-3">
          {q.content ? (
            <QuestionView type={q.type} content={q.content} imageSrc={q.hasImage ? IMG(q.id) : null} narrow />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı görsel
            <img src={IMG(q.id)} alt="" loading="lazy" className="mx-auto block h-auto max-w-full bg-white" />
          )}
        </span>
      </button>
      {(overflows || full) && (
        <button type="button" aria-expanded={full} className="border-t border-dashed border-rule px-2 py-1.5 text-[13px] text-lead underline underline-offset-2 hover:text-graphite" onClick={() => setFull(!full)}>
          {full ? "Kısalt" : "Devamını göster"}
        </button>
      )}
    </>
  );
}

/** Yukarı / aşağı / çıkar düğmesi: parmakla da rahat basılacak boyutta (32 px). */
export function IconBtn({ onClick, disabled, label, d, danger = false }: { onClick: () => void; disabled?: boolean; label: string; d: string; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`grid size-8 place-items-center rounded-md text-lead ring-1 ring-rule hover:bg-graphite/5 disabled:opacity-30 disabled:hover:bg-transparent ${danger ? "hover:text-red-700" : "hover:text-graphite"}`}
    >
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={d} />
      </svg>
    </button>
  );
}

/** Denemede aynı / benzer soru uyarısı: seçilen listede soru başına, havuzda "seçilene benzer" etiketi. */
export function ClashNote({ near, where, pool = false }: { near?: { id: string; kind: SimilarKind }; where: Map<string, string>; pool?: boolean }) {
  if (!near) return null;
  const at = where.get(near.id) ?? "";
  const text = pool ? `${SIMILAR_KINDS[near.kind].label}: seçilen ${at}` : `${near.kind === "same" ? "Aynısı" : "Benzeri"} denemede: ${at}`;
  return (
    <span
      className={`text-[11px] ${pool ? "border-t border-rule/60 bg-amber-50 px-2 py-0.5" : "max-w-40 text-right"} ${near.kind === "same" ? "font-semibold text-amber-800" : "text-amber-700"}`}
      title={SIMILAR_KINDS[near.kind].hint}
    >
      {text}
    </span>
  );
}
