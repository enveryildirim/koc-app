import { DIFFICULTY, QUESTION_TYPES, type QuestionType } from "@/modules/question-bank";
import { bankTopicName, gradeName, PAGE } from "./bankExam";
import BankExamAutoPick from "./BankExamAutoPick";
import { ClashNote, Thumb } from "./BankExamParts";
import type { BankExamBuilderState } from "./useBankExamBuilder";

/** Soru havuzu: süzgeçler, otomatik seçim ve eklenebilir soru kartları. */
export default function BankExamPool({ b }: { b: BankExamBuilderState }) {
  const { pool, addedInPool, f, filter, subjects, grades, gradeChoices, topicChoices, topicGroups, room, course, seenByRoom, hiddenOpen, pageItems, page, pages, setPage, search, contents, contentError, reloadContents, where, sec, secs, add, remove, nearChosen } = b;
  function goToPage(next: number) {
    setPage(next);
    document.getElementById("sinav-soru-havuzu")?.focus();
  }
  return (
    <section className="min-w-0">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
        <h2 id="sinav-soru-havuzu" tabIndex={-1} className="card-title scroll-mt-4">Soru havuzu</h2>
        <span className="num text-[13px] text-lead" aria-live="polite">
          {!search.pending && !search.error && <>{pool.length} soru{addedInPool > 0 ? ` · ${addedInPool} tanesi eklendi` : ""}</>}
        </span>
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <select className="input w-auto" value={f.subject} onChange={(e) => filter({ subject: e.target.value, topic: "" })} aria-label="Ders">
          <option value="">Tüm dersler</option>
          {subjects.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
        {grades.length > 0 && (
          <select className="input w-auto" value={f.grade} onChange={(e) => filter({ grade: e.target.value, topic: "" })} aria-label="Düzey">
            <option value="">Tüm sınıflar</option>
            {gradeChoices.map((g) => <option key={g} value={g}>{gradeName(g)}</option>)}
          </select>
        )}
        <select className="input w-auto max-w-64 min-w-40 flex-1" value={f.topic} onChange={(e) => filter({ topic: e.target.value })} aria-label="Konu">
          <option value="">{`Tüm konular (${topicChoices.length})`}</option>
          {f.subject
            ? topicChoices.map((t) => <option key={t.key} value={t.key}>{t.topic}</option>)
            : topicGroups.map(([s, ts]) => (
                <optgroup key={s} label={s}>
                  {ts.map((t) => <option key={t.key} value={t.key}>{t.topic}</option>)}
                </optgroup>
              ))}
        </select>
        <select className="input w-auto" value={f.difficulty} onChange={(e) => filter({ difficulty: e.target.value })} aria-label="Zorluk">
          <option value="">Her zorluk</option>
          {Object.entries(DIFFICULTY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input type="search" className="input w-48" maxLength={200} value={f.q} onChange={(e) => filter({ q: e.target.value })} placeholder="Soru metninde ara…" aria-label="Soru metninde ara" />
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={f.unused} onChange={(e) => filter({ unused: e.target.checked })} />
          Yalnız hiç kullanılmamış
        </label>
        {room && course && (
          <label className="flex items-center gap-1.5" title={`${course.classroomName} sınıfının daha önceki sınav ya da çalışma kağıtlarında gördüğü sorular`}>
            <input type="checkbox" checked={f.unseen} onChange={(e) => filter({ unseen: e.target.checked })} />
            {course.classroomName} görmedi{seenByRoom > 0 && f.unseen ? <span className="text-lead"> ({seenByRoom} gizli)</span> : null}
          </label>
        )}
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={f.hideAdded} onChange={(e) => filter({ hideAdded: e.target.checked })} />
          Eklenenleri gizle
        </label>
        {hiddenOpen > 0 && <span className="w-full text-xs text-lead">{hiddenOpen} açık uçlu / boşluk doldurma soru optikle okunamadığı için gösterilmiyor; çalışma kağıdında kullanılabilir.</span>}
      </div>

      <BankExamAutoPick b={b} />

      {contentError && (
        <p className="mb-2 text-sm text-red-700" role="status">
          Önizlemeler yüklenemedi. <button className="font-semibold underline" onClick={reloadContents}>Yeniden dene</button>
        </p>
      )}
      {search.pending ? (
        <p className="py-4 text-sm text-lead" role="status">Sorular aranıyor…</p>
      ) : search.error ? (
        <p className="py-4 text-sm text-red-700" role="status">
          {search.error} <button className="font-semibold underline" onClick={search.reload}>Aramayı yeniden dene</button>
        </p>
      ) : pool.length === 0 ? (
        <div className="rounded-lg border border-dashed border-lead/40 px-4 py-6 text-center text-sm text-lead">
          Bu süzgece uyan soru yok.{" "}
          <button className="font-semibold text-graphite underline" onClick={() => filter({ topic: "", difficulty: "", q: "", unused: false, hideAdded: false })}>
            Konu, zorluk ve aramayı temizle
          </button>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {pageItems.map((q) => {
            const at = where.get(q.id);
            const topic = bankTopicName(q);
            const content = contents.get(q.id);
            const thumb = <Thumb q={q} content={content} card className={content ? "max-h-44 px-1" : "mx-auto max-h-44 w-auto"} />;
            return (
              <li key={q.id} className={`card flex flex-col overflow-hidden ${at ? "ring-2 ring-emerald-600/70" : ""}`}>
                {at ? (
                  <div className="bg-surface p-1.5 opacity-60">
                    {thumb}
                  </div>
                ) : (
                  <button onClick={() => add([q.id])} className="block bg-surface p-1.5 text-left" title={`“${sec.name}” bölümüne ekle`}>
                    {thumb}
                  </button>
                )}
                <div className="mt-auto flex items-center gap-1.5 border-t border-rule px-2 py-1 text-xs text-lead">
                  <span className="min-w-0 truncate" title={topic || q.subject}>{topic || q.subject}</span>
                  {!q.curriculumTopicId && <span className="shrink-0">· Kazanım bağı yok</span>}
                  <span className="ml-auto shrink-0">{DIFFICULTY[q.difficulty]}</span>
                  {room && course && q.classIds.includes(room) ? (
                    <span className="shrink-0 font-semibold text-amber-700" title="Bu sınıf soruyu daha önce gördü">· {course.classroomName} gördü</span>
                  ) : q.uses > 0 ? (
                    <span className="shrink-0 text-amber-700" title="Daha önce sınav ya da çalışma kağıdında kullanıldı">· {q.uses}×</span>
                  ) : null}
                  {q.type !== "MC" && <span className="shrink-0">· {QUESTION_TYPES[q.type as QuestionType]?.short}</span>}
                  {q.type === "MC" || q.type === "TF" ? (
                    <span className={`shrink-0 font-semibold ${q.answer ? "text-graphite" : "text-red-700"}`} title={q.answer ? "Doğru cevap" : "Cevabı girilmemiş"}>{q.answer || "?"}</span>
                  ) : null}
                </div>
                <ClashNote near={nearChosen(q.id)} where={where} pool />
                {at ? (
                  <div className="flex items-center gap-2 border-t border-rule bg-emerald-50 px-2 py-1 text-[13px]">
                    <span className="font-semibold text-emerald-800">✓ Eklendi · {at}</span>
                    <button className="ml-auto rounded px-2 py-0.5 text-lead ring-1 ring-rule hover:text-red-700" onClick={() => remove(q.id)}>Çıkar</button>
                  </div>
                ) : (
                  <button className="border-t border-rule px-2 py-1.5 text-[13px] font-semibold hover:bg-graphite/5" onClick={() => add([q.id])}>
                    + Ekle{secs.length > 1 && <span className="font-normal text-lead"> → {sec.name}</span>}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 && (
        <nav className="mt-3 flex flex-wrap items-center justify-between gap-2" aria-label="Soru havuzu sayfaları">
          <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => goToPage(page - 1)}>Önceki</button>
          <span className="num text-sm text-lead" aria-live="polite">{page} / {pages}. sayfa · {(page - 1) * PAGE + 1}–{Math.min(page * PAGE, pool.length)}. sorular</span>
          <button type="button" className="btn-secondary" disabled={page >= pages} onClick={() => goToPage(page + 1)}>Sonraki</button>
        </nav>
      )}
    </section>
  );
}
