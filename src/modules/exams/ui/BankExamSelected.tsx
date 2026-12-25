import Link from "next/link";
import { ANSWERS, answerLabel, DIFFICULTY, OPTION_LETTERS, QUESTION_TYPES, type QuestionType } from "@/modules/question-bank";
import { EXAM_TYPES } from "../domain";
import { ClashNote, IconBtn, Thumb } from "./BankExamParts";
import type { BankExamBuilderState } from "./useBankExamBuilder";

/** Seçilen sorular: etkin bölümün düzenleyicisi, özeti, soru listesi ve kaydetme düğmeleri. */
export default function BankExamSelected({ b }: { b: BankExamBuilderState }) {
  const { meta, sec, secOffset, secs, renameSection, clearSection, deleteSection, secQs, byDiff, topicsOpen, setTopicsOpen, secTopics, sortSection, byId, issueOf, allowed, answeredHere, setAnswer, where, nearChosen, move, remove, setReading } = b;
  return (
    <section id="secilenler" className="min-w-0 scroll-mt-4 lg:sticky lg:top-4 lg:self-start">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {meta.type === "SERBEST" ? (
          <label className="flex items-center gap-1.5 text-[13px] text-lead">
            Bölüm adı
            <input className="input w-44 font-semibold text-graphite" value={sec.name} onChange={(e) => renameSection(e.target.value)} placeholder="Ör. Türkçe" />
          </label>
        ) : (
          <h2 className="card-title">{sec.name}</h2>
        )}
        <span className="num text-[13px] text-lead">{sec.items.length}{sec.target ? ` / ${sec.target} soru` : " soru"}</span>
        {sec.items.length > 0 && <button className="ml-auto text-xs text-lead hover:text-graphite" onClick={clearSection}>Bölümü boşalt</button>}
        {meta.type === "SERBEST" && secs.length > 1 && (
          <button className="link-danger" onClick={deleteSection}>Bölümü sil</button>
        )}
      </div>
      {secQs.length > 0 && (
        <div className="mb-2 rounded-md bg-graphite/[0.04] px-2.5 py-1.5 text-[13px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {[1, 2, 3].map((d) => (
              <span key={d} className={byDiff[d - 1] ? "" : "text-lead"}>
                {DIFFICULTY[d]} <b className="num">{byDiff[d - 1]}</b>
              </span>
            ))}
            <button className="text-lead underline decoration-dotted underline-offset-2 hover:text-graphite" onClick={() => setTopicsOpen(!topicsOpen)} aria-expanded={topicsOpen}>
              {secTopics.length} konu {topicsOpen ? "▴" : "▾"}
            </button>
            {secQs.length > 1 && (
              <select className="input ml-auto w-auto py-0.5 text-[13px]" value="" onChange={(e) => sortSection(e.target.value)} aria-label="Soruları sırala">
                <option value="" disabled>Sırala…</option>
                <option value="curriculum">Müfredat sırasına göre</option>
                <option value="difficulty">Kolaydan zora</option>
                <option value="shuffle">Karıştır</option>
              </select>
            )}
          </div>
          {topicsOpen && (
            <ul className="mt-1.5 space-y-0.5 border-t border-rule/70 pt-1.5 text-xs">
              {secTopics.map(([t, v]) => (
                <li key={t} className="flex gap-2">
                  <span className="min-w-0 flex-1 truncate" title={t}>{t}</span>
                  <span className="num shrink-0 font-semibold">{v.n}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {sec.target > 0 && sec.items.length !== sec.target && (
        <p className="mb-2 text-xs text-lead">{EXAM_TYPES[meta.type].label} şablonunda bu bölüm {sec.target} soru; optik form seçtiğiniz soru sayısına göre hazırlanır.</p>
      )}

      {sec.items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-lead/40 px-4 py-8 text-center text-sm text-lead">Havuzdaki sorulardan “+ Ekle” ile seçin ya da Otomatik seç’e soru sayısı yazıp ekleyin.</p>
      ) : (
        <ol className="card max-h-[70vh] divide-y divide-rule/70 overflow-y-auto">
          {sec.items.map((id, i) => {
            const q = byId.get(id);
            const issue = issueOf(q);
            const letters = q?.type === "TF" ? ["D", "Y"] : q?.type === "MC" ? (q.content?.options ? OPTION_LETTERS.slice(0, q.content.options.length) : ANSWERS.slice(0, allowed.length)) : [];
            // Cevap seçimi yalnız cevabı olmayan soruda (ve bu ekranda cevabı girilende, düzeltilebilsin diye)
            const pick = letters.length > 0 && (!q?.answer || answeredHere.has(id));
            return (
              <li key={id} className="flex items-start gap-2 px-2 py-1.5">
                <span className="num w-6 pt-1 text-right text-sm font-semibold">{secOffset + i + 1}</span>
                {q ? (
                  <button type="button" aria-haspopup="dialog" title="Soruyu büyüt" className="min-w-0 flex-1 cursor-zoom-in text-left" onClick={() => setReading({ id, ids: sec.items })}>
                    <Thumb q={q} card className={q.content ? "max-h-24" : "max-h-24 max-w-full object-left"} />
                  </button>
                ) : <span className="flex-1" />}
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {pick ? (
                    <div className="flex flex-col items-end gap-0.5" title="Seçtiğiniz cevap soru havuzundaki soruya da kaydedilir">
                      <span className={`text-[11px] ${q?.answer ? "text-lead" : "font-semibold text-red-700"}`}>{q?.answer ? "Cevap" : "Cevap yok, seçin:"}</span>
                      <div className="flex gap-0.5" role="group" aria-label={`${secOffset + i + 1}. soru cevabı`}>
                        {letters.map((a) => (
                          <button
                            key={a}
                            aria-pressed={q?.answer === a}
                            onClick={() => setAnswer(id, a)}
                            title={q?.type === "TF" ? answerLabel("TF", a) : undefined}
                            className={`size-6 rounded-full border text-[11px] font-semibold ${q?.answer === a ? "border-graphite bg-graphite text-surface" : q?.answer ? "border-ink/40 text-lead" : "border-red-300 text-red-700"}`}
                          >
                            {a}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : q && letters.length > 0 ? (
                    <span className="text-[12px] text-lead" title="Doğru cevap (soru havuzunda düzenlenir)">
                      Cevap <b className="text-graphite">{answerLabel(q.type, q.answer)}</b>
                    </span>
                  ) : (
                    <span className="max-w-32 truncate text-[11px] text-lead">{QUESTION_TYPES[q?.type as QuestionType]?.label}</span>
                  )}
                  {issue && issue !== "cevap yok" && <span className="max-w-40 text-right text-[11px] text-red-700">{issue}</span>}
                  <ClashNote near={nearChosen(id)} where={where} />
                  <div className="flex gap-1">
                    <IconBtn onClick={() => move(i, -1)} disabled={i === 0} label="Yukarı taşı" d="M6 15l6-6 6 6" />
                    <IconBtn onClick={() => move(i, 1)} disabled={i === sec.items.length - 1} label="Aşağı taşı" d="M6 9l6 6 6-6" />
                    <IconBtn onClick={() => remove(id)} label="Sınavdan çıkar" d="M6 6l12 12M18 6L6 18" danger />
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <BankExamSaveBar b={b} />
    </section>
  );
}

/** Önizle / oluştur düğmeleri, uyarılar ve sonuç iletisi. */
function BankExamSaveBar({ b }: { b: BankExamBuilderState }) {
  const { total, busy, create, isEdit, created, worksheet, problems, pairs, msg, setPreview } = b;
  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className="btn-secondary" disabled={!total} onClick={() => setPreview(true)}>Önizle</button>
        <button className="btn-primary" disabled={busy} onClick={create}>{isEdit ? (busy ? "Kaydediliyor…" : `Değişiklikleri kaydet (${total} soru)`) : created ? "Oluşturuldu" : busy ? "Oluşturuluyor…" : `${worksheet ? "Çalışma kağıdını oluştur" : "Denemeyi oluştur"} (${total} soru)`}</button>
        {problems.length > 0 && <span className="text-xs text-red-700">{problems.length} soruda cevap sorunu var</span>}
        {pairs.same + pairs.sibling > 0 && (
          <span className="text-xs text-amber-700" title="Aynı soru: olası tekrar. Benzer soru: aynı kalıp, başka sayılar; biri diğerinin cevabını ele verebilir.">
            {[pairs.same && `${pairs.same} çift aynı soru`, pairs.sibling && `${pairs.sibling} çift benzer soru`].filter(Boolean).join(", ")}
          </span>
        )}
      </div>
      {msg && (
        <p className={`mt-2 text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`} role="status">
          {msg.text}
          {created && (
            <>
              {" "}
              <Link href={`/kurum/denemeler/${created}/kitapcik`} className="font-semibold underline">Kitapçığı aç</Link>
            </>
          )}
        </p>
      )}
      <p className="mt-2 text-xs text-lead">Cevap anahtarı ve konular seçilen sorulardan kendiliğinden doldurulur; sonra soru kitapçığını yazdırabilirsiniz.</p>
    </>
  );
}
