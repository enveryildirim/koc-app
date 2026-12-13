import { useState } from "react";
import QuestionView from "@/modules/question-bank/ui/QuestionView";
import { IMG, type Item, type ItemContents, type Sec } from "./bankExam";

/** Sınavın önizlemesi: bölüm başlıkları ve kesintisiz soru numaralarıyla, kitapçıktaki sırada (A kitapçığı). */
export default function BankExamPreview({ name, secs, byId, contents, error, reload, onClose }: {
  name: string; secs: Sec[]; byId: Map<string, Item>; contents: ItemContents;
  error?: string; reload: () => void; onClose: () => void;
}) {
  const [answers, setAnswers] = useState(false);
  const shownSecs = secs.filter((s) => s.items.length);
  let no = 0;
  return (
    <div className="fixed inset-0 z-50 flex justify-center overflow-y-auto bg-black/50 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Sınav önizlemesi" onClick={onClose} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="h-fit w-full max-w-3xl rounded-lg bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-t-lg border-b border-rule bg-surface px-4 py-2">
          <h2 className="mr-auto card-title">Önizleme{name.trim() ? `: ${name.trim()}` : ""}</h2>
          <label className="flex items-center gap-1.5 text-[13px]">
            <input type="checkbox" checked={answers} onChange={(e) => setAnswers(e.target.checked)} />
            Cevapları göster
          </label>
          <button className="btn-secondary py-1" onClick={onClose} autoFocus>Kapat</button>
        </div>
        <div className="px-5 py-4">
          {error && <p className="mb-3 text-sm text-red-700" role="status">{error} <button className="font-semibold underline" onClick={reload}>Yeniden dene</button></p>}
          {shownSecs.map((s, si) => (
            <section key={si} className={si ? "mt-6" : ""}>
              {shownSecs.length > 1 && (
                <h3 className="mb-2 border-b border-rule pb-1 font-bold">
                  {s.name} <span className="font-normal text-lead">({s.items.length} soru)</span>
                </h3>
              )}
              <ol className="space-y-4">
                {s.items.map((id) => {
                  const q = byId.get(id);
                  const content = contents.get(id);
                  no++;
                  return (
                    <li key={id} className="flex gap-2">
                      <span className="num w-7 shrink-0 text-right font-bold">{no}.</span>
                      <div className="min-w-0 flex-1">
                        {!q ? (
                          <span className="text-sm text-lead">Soru bulunamadı.</span>
                        ) : content === undefined ? (
                          <span className="text-sm text-lead">{error ? "Önizleme yüklenemedi." : "Önizleme yükleniyor…"}</span>
                        ) : content ? (
                          <QuestionView type={q.type} content={content} imageSrc={q.hasImage ? IMG(q.id) : null} answer={answers ? q.answer : undefined} />
                        ) : q.hasImage ? (
                          // eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı görsel
                          <img src={IMG(q.id)} alt="" className="h-auto max-w-full bg-white" />
                        ) : <span className="text-sm text-lead">Önizleme yok.</span>}
                        {q && answers && !content && <p className="mt-1 text-sm font-semibold text-emerald-800">Cevap: {q.answer || "?"}</p>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
