import { DIFFICULTY } from "@/modules/question-bank";
import type { BankExamBuilderState } from "./useBankExamBuilder";

/** Otomatik seçim: süzgece uyan, eklenmemiş sorulardan zorluğa ya da konulara göre */
export default function BankExamAutoPick({ b }: { b: BankExamBuilderState }) {
  const { autoMode, setAutoMode, scope, f, availSubjects, availBy, mix, setMix, topicRows, everyTopic, setEveryTopic, perTopic, setPerTopic, want, sec, randomFill, topicFill } = b;
  return (
    <div className="card mb-3 px-3 py-2.5 text-[13px]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="font-semibold">Otomatik seç</span>
        <div className="flex rounded-md ring-1 ring-rule" role="group" aria-label="Otomatik seçim türü">
          {(
            [
              ["difficulty", "Zorluğa göre"],
              ["topic", "Konulara göre"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} aria-pressed={autoMode === k} onClick={() => setAutoMode(k)} className={`px-2.5 py-0.5 first:rounded-l-md last:rounded-r-md ${autoMode === k ? "bg-graphite font-semibold text-surface" : "text-lead hover:text-graphite"}`}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-lead">Süzgece uyan sorulardan: {scope.join(" · ")}</p>
      {!f.subject && availSubjects > 1 && <p className="mt-1 text-xs text-amber-700">Ders seçilmedi: sorular {availSubjects} farklı dersten seçilebilir.</p>}
      {autoMode === "difficulty" ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
          {[1, 2, 3].map((d) => (
            <label key={d} className="flex items-center gap-1.5">
              <span className="font-medium">{DIFFICULTY[d]}</span>
              <input
                type="number"
                min={0}
                max={availBy(d)}
                disabled={!availBy(d) && !mix[d]}
                className="input w-14 px-1.5 py-0.5 text-center"
                value={mix[d] || ""}
                placeholder="0"
                onChange={(e) => setMix({ ...mix, [d]: Math.max(0, Number(e.target.value) || 0) })}
              />
              <span className="num text-lead">/ {availBy(d)} var</span>
            </label>
          ))}
        </div>
      ) : topicRows.length === 0 ? (
        <p className="mt-2 text-lead">Süzgece uyan konulu soru yok.</p>
      ) : (
        <div className="mt-2">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5">
              Her konudan
              <input type="number" min={1} max={20} className="input w-14 px-1.5 py-0.5 text-center" value={everyTopic} onChange={(e) => setEveryTopic(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
              soru
            </label>
            <button className="btn-secondary py-0.5" onClick={() => setPerTopic(Object.fromEntries(topicRows.filter((r) => r.avail).map((r) => [r.key, everyTopic])))}>
              Tüm konulara yaz
            </button>
            {want > 0 && (
              <button className="text-xs text-lead underline hover:text-graphite" onClick={() => setPerTopic({})}>
                Sayıları temizle
              </button>
            )}
          </div>
          <ul className="max-h-72 divide-y divide-rule/60 overflow-y-auto rounded-md ring-1 ring-rule">
            {topicRows.map((r) => (
              <li key={r.key} className={`flex items-center gap-2 px-2 py-1 ${perTopic[r.key] ? "bg-graphite/[0.04]" : ""}`}>
                <span className="min-w-0 flex-1 truncate" title={r.topic}>{r.topic}</span>
                {r.added > 0 && <span className="shrink-0 text-xs text-emerald-700" title="Bu konudan denemeye eklenmiş soru">✓ {r.added}</span>}
                <span className={`num shrink-0 text-right text-xs ${perTopic[r.key] > r.avail ? "font-semibold text-amber-800" : "text-lead"}`}>
                  {perTopic[r.key] > r.avail ? `${perTopic[r.key] - r.avail} eksik · ` : ""}{r.avail} var
                </span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  aria-label={`${r.topic}: kaç soru`}
                  className="input w-14 shrink-0 px-1.5 py-0.5 text-center"
                  value={perTopic[r.key] || ""}
                  placeholder="0"
                  onChange={(e) => setPerTopic({ ...perTopic, [r.key]: Math.max(0, Math.min(120, Math.floor(Number(e.target.value) || 0))) })}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <button className="btn-secondary py-1" disabled={!want || b.search.pending || !!b.search.error} onClick={autoMode === "topic" ? topicFill : randomFill}>
          {want ? `${want} soruyu “${sec.name}” bölümüne ekle` : autoMode === "topic" ? "Konulara soru sayısı yazın" : "Kaç soru istediğinizi yazın"}
        </button>
        <span className="text-xs text-lead">
          {autoMode === "topic" ? "Konular müfredat sırasıyla eklenir; konu içinde zorluklar dağıtılır. " : ""}Önce hiç kullanılmamış sorular seçilir; eklenenlere benzeyen sorular atlanır.
        </span>
      </div>
    </div>
  );
}
