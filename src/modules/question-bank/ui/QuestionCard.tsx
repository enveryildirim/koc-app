import Link from "next/link";
import { BASIS, DIFFICULTY, isBasis, QUESTION_TYPES, type BankUsage, type QuestionType } from "../index";
import QuestionView from "./QuestionView";
import AgentNote from "./AgentNote";
import AnswerControl from "./AnswerControl";
import CutImage from "./CutImage";
import SimilarBadge from "./SimilarBadge";
import UsageLine from "./UsageLine";
import { API, gradeLabel, type GridItem } from "./gridShared";

/** Havuz ızgarasında tek soru kartı: seçim, rozetler, içerik, kullanım, cevap, onay satırı. */
export default function QuestionCard({
  q,
  selected: on,
  similar,
  duplicate,
  usage,
  busy,
  onToggle,
  onOpen,
  onSetAnswer,
  onRemove,
  onApprove,
}: {
  q: GridItem;
  selected: boolean;
  similar?: { same: number; sibling: number };
  /** Tekrar süzgecinde grup numarası; `keep`: grupta kalması önerilen soru */
  duplicate?: { group: number; keep: boolean };
  usage?: BankUsage;
  busy: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onSetAnswer: (answer: string) => void;
  onRemove: () => void;
  onApprove: () => void;
}) {
  return (
    <li className={`card flex flex-col overflow-hidden ${on ? "ring-2 ring-ink" : ""}`}>
      <div className="flex border-b border-rule text-[13px]">
        <label className="grid w-10 shrink-0 cursor-pointer place-items-center border-r border-rule bg-paper/70 hover:bg-mist" title="Soruyu seç">
          <input className="size-3.5 cursor-pointer accent-ink" type="checkbox" checked={on} onChange={onToggle} aria-label="Soruyu seç" />
        </label>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={onOpen}
          className="group flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left leading-snug hover:bg-mist/60 focus-visible:-outline-offset-2"
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {q.origin === "AI" && (
                <span className="shrink-0 text-xs text-lead" title={`Yapay zekâ agent'ı ile (MCP) eklendi${isBasis(q.basis) ? `: ${BASIS[q.basis].hint.toLocaleLowerCase("tr-TR")}` : ""}${q.aiBy ? `. Bağlantı: ${q.aiBy}` : ""}`}>
                  YZ{isBasis(q.basis) ? ` · ${BASIS[q.basis].label}` : ""}{q.needsReview && q.aiBy ? ` · ${q.aiBy}` : ""}
                </span>
              )}
              {q.needsReview && (q.basis === "transcribed" || !q.basis) && q.answerBy === "agent" && (
                <span className="badge shrink-0 bg-amber-100 text-amber-900" title="Cevap anahtarı yoktu; cevabı agent çözdü. Onaylamadan önce cevabı kontrol edin.">Cevabı agent çözdü</span>
              )}
              {duplicate && (
                <span
                  className={`badge shrink-0 ${duplicate.keep ? "bg-emerald-50 text-emerald-700" : "bg-mist text-graphite"}`}
                  title={duplicate.keep ? "Bu grupta kalması önerilen soru: kullanılmış olan, yoksa en eski" : "Aynı gruptaki tekrar"}
                >
                  Grup {duplicate.group}{duplicate.keep ? " · kalsın" : ""}
                </span>
              )}
              <SimilarBadge s={similar} />
              {q.generalPublished && !q.archived && !q.needsReview && <span className="badge shrink-0 bg-ink-soft text-ink">Genel yayında</span>}
              <span className="ml-auto text-right text-xs text-lead">
                <span>{QUESTION_TYPES[q.type as QuestionType]?.label ?? q.type}</span>
                {q.level && <span title="Bilişsel düzey"> · {q.level}</span>}
                <span title="Zorluk"> · {DIFFICULTY[q.difficulty]}</span>
              </span>
            </span>
            <span className="mt-1 line-clamp-2" title={[q.subject, q.grade && gradeLabel(q.grade), q.topic || "konu yok"].filter(Boolean).join(" · ")}>
              <b className="font-semibold group-hover:text-ink group-hover:underline">{q.subject}</b>
              {q.grade && <span className="text-lead"> · {gradeLabel(q.grade)}</span>}
              <span className="text-lead"> · {q.topic || "konu yok"}</span>
            </span>
          </span>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0 text-lead group-hover:text-ink">
            <path d="m6 4 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      {q.outcome && (q.outcome.code || q.outcome.text) && (
        <p className="border-b border-rule/60 px-2.5 py-1 text-xs text-lead" title={[q.outcome.unit, q.outcome.code, q.outcome.text].filter(Boolean).join(" · ")}>
          {/* Kırpma iç öğede: dolgu alanında üçüncü satırın ucu görünmesin */}
          <span className="line-clamp-2">
            <span className="font-semibold text-graphite">Kazanım: </span>
            {q.outcome.code && <b className="mr-1 font-semibold text-graphite">{q.outcome.code}</b>}
            {q.outcome.text}
          </span>
        </p>
      )}
      {q.needsReview && q.agentNote && <AgentNote note={q.agentNote} className="border-b border-rule/60 px-2.5 py-1.5" />}
      {q.content ? (
        <div className="relative max-h-80 flex-1 overflow-hidden bg-surface p-3 text-graphite">
          <QuestionView type={q.type} content={q.content} imageSrc={q.hasImage ? `${API}/${q.id}/image` : null} answer={q.answer} card />
        </div>
      ) : (
        <CutImage src={`${API}/${q.id}/image`} alt={`${q.subject} sorusu`} />
      )}
      <UsageLine q={q} u={usage} onOpen={() => onOpen()} />
      <div className="flex items-center gap-2 border-t border-rule px-2.5 py-1.5">
        <AnswerControl q={q} busy={busy} onSet={(answer) => onSetAnswer(answer)} />
        {/* Sağ grup daralmaz (düğmeler kesilmesin); uzun cevap solda kısalır, kaynak metni burada en fazla %60 yer kaplar */}
        <span className="ml-auto flex max-w-[60%] shrink-0 items-center gap-2 text-xs text-lead">
          {q.explanation && (
            <button type="button" onClick={() => onOpen()} className="badge shrink-0 bg-mist text-graphite hover:bg-rule" title="Çözümü göster">Çözümlü</button>
          )}
          {!q.content && (
            <button
              type="button"
              onClick={() => onOpen()}
              className={`badge shrink-0 hover:bg-rule ${q.transcript ? "bg-mist text-graphite" : "bg-surface text-lead ring-1 ring-rule"}`}
              title={q.transcript ? `Metni ${q.transcriptBy === "AI" ? "yapay zekâ ile çıkarıldı" : "elle yazıldı"}: aranabilir, benzerleri bulunur` : "Metni yok: aramada ve benzer soru bulmada kullanılamaz. Yazmak için tıklayın"}
            >
              {q.transcript ? (q.transcriptBy === "AI" ? "Metin · YZ" : "Metin") : "Metinsiz"}
            </button>
          )}
          {/* Düzey üstteki ders satırında; burada yalnız kaynak */}
          <span className="truncate" title={[q.sourceNote, q.source ? `${q.source.name}${q.page ? `, s. ${q.page}` : ""}` : ""].filter(Boolean).join(" · ")}>
            {q.sourceNote || (q.content ? "" : q.source ? `${q.source.name}${q.page ? `, s. ${q.page}` : ""}` : "Kaynak silinmiş")}
          </span>
          {q.content && <Link href={`/kurum/soru-havuzu/yaz?id=${q.id}`} className="shrink-0 font-semibold text-graphite hover:underline">Düzenle</Link>}
          {!usage && <button type="button" onClick={() => onOpen()} className="shrink-0 font-semibold text-graphite hover:underline">Ayrıntı</button>}
        </span>
      </div>
      {q.needsReview && (
        <div className="flex items-center gap-2 border-t border-rule bg-mist/60 px-2.5 py-1.5 text-xs text-lead">
          {similar?.same ? (
            <button type="button" onClick={() => onOpen()} className="text-left font-semibold text-amber-800 hover:underline">Havuzda aynısı var: karşılaştırın</button>
          ) : (
            <span>Onay bekliyor: onaylanana kadar havuzda ve sınav kurarken görünmez.</span>
          )}
          <button type="button" disabled={busy} onClick={() => onRemove()} className="link-danger ml-auto shrink-0 px-2">Sil</button>
          <button type="button" disabled={busy} onClick={() => onApprove()} className="btn-primary shrink-0 px-3 py-1 text-xs">Onayla</button>
        </div>
      )}
    </li>
  );
}
