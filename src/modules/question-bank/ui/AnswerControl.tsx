import { ANSWERS, answerLabel, OPTION_LETTERS } from "../index";
import type { GridItem } from "./gridShared";

/** Kart altındaki cevap: test ve D/Y'de tıklanır; boşluk doldurma ve açık uçluda yazılan cevap gösterilir (Düzenle ile değişir). */
export default function AnswerControl({ q, busy, onSet }: { q: GridItem; busy: boolean; onSet: (a: string) => void }) {
  const pill = (on: boolean) => `rounded-full border text-[11px] font-semibold ${on ? "border-graphite bg-graphite text-surface" : "border-ink/40 text-lead hover:border-graphite"}`;
  if (q.type === "TF")
    return (
      <div className="flex gap-0.5" role="group" aria-label="Doğru cevap">
        {(["D", "Y"] as const).map((v) => (
          <button key={v} type="button" disabled={busy} aria-pressed={q.answer === v} onClick={() => onSet(q.answer === v ? "" : v)} className={`h-6 px-2 ${pill(q.answer === v)}`}>
            {answerLabel("TF", v)}
          </button>
        ))}
      </div>
    );
  if (q.type === "FILL" || q.type === "OPEN")
    return q.answer ? (
      <span dir="auto" className="min-w-0 truncate text-xs" title={answerLabel(q.type, q.answer)}>Cevap: {answerLabel(q.type, q.answer)}</span>
    ) : (
      <span className={`text-xs ${q.type === "FILL" ? "text-red-700" : "text-lead"}`}>{q.type === "FILL" ? "Cevap yok" : "Örnek cevap yok"}</span>
    );
  const letters = q.content?.options ? OPTION_LETTERS.slice(0, q.content.options.length) : ANSWERS;
  return (
    <div className="flex gap-0.5" role="group" aria-label="Doğru cevap">
      {letters.map((a) => (
        <button key={a} type="button" disabled={busy} aria-pressed={q.answer === a} onClick={() => onSet(q.answer === a ? "" : a)} className={`size-6 ${pill(q.answer === a)}`}>
          {a}
        </button>
      ))}
    </div>
  );
}
