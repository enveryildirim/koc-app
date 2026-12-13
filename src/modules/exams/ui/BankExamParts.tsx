import { SIMILAR_KINDS, type QuestionContent, type SimilarKind } from "@/modules/question-bank";
import QuestionView from "@/modules/question-bank/ui/QuestionView";
import { IMG, type Item } from "./bankExam";

/** Soru önizlemesi: kesilmiş soruda görsel, yazılanda küçük metin görünümü. */
export function Thumb({ q, content, className, card = false }: { q: Item; content: QuestionContent | null | undefined; className: string; card?: boolean }) {
  if (content)
    return (
      <div className={`overflow-hidden text-left text-graphite ${className}`}>
        <QuestionView type={q.type} content={content} imageSrc={q.hasImage ? IMG(q.id) : null} compact card={card} />
      </div>
    );
  if (content === undefined || !q.hasImage)
    return <div className={`min-h-10 px-2 py-1 text-xs text-lead ${className}`}>{content === undefined ? "Önizleme yükleniyor…" : "Önizleme yok."}</div>;
  // eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı görsel
  return <img src={IMG(q.id)} alt="" loading="lazy" className={`bg-white object-contain ${className}`} />;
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
