import { useState } from "react";
import Link from "next/link";
import { answerLabel, DIFFICULTY, QUESTION_TYPES, type BankUsage, type QuestionType } from "../index";
import { PublishControls } from "./ShareControls";
import AgentNote from "./AgentNote";
import SimilarList from "./SimilarList";
import TranscriptEditor from "./TranscriptEditor";
import QuestionView from "./QuestionView";
import CutImage from "./CutImage";
import { API, fmtDay, gradeLabel, type GridItem } from "./gridShared";

/** Yan panel: her kullanım (sınav / çalışma kağıdı, tarih, gören sınıflar, sonuç) ve ölçülen zorluk. */
export default function UsageDetail({
  q,
  institutionId,
  u,
  busy,
  onDifficulty,
  onArchive,
  onNotes,
}: {
  q: GridItem;
  institutionId: string;
  u?: BankUsage;
  busy: boolean;
  onDifficulty: (d: number) => void;
  onArchive: () => void;
  onNotes: (set: { explanation: string; sourceNote: string }) => void;
}) {
  const measured = u?.measured;
  const title = [q.subject, q.grade && gradeLabel(q.grade), q.topic].filter(Boolean).join(" · ");
  const imageSrc = q.hasImage ? `${API}/${q.id}/image` : null;
  const content = q.content ?? (imageSrc ? null : q.transcript);
  const [zoom, setZoom] = useState(100);
  const [explanation, setExplanation] = useState(q.explanation);
  const [sourceNote, setSourceNote] = useState(q.sourceNote);
  const dirty = explanation.trim() !== q.explanation || sourceNote.trim() !== q.sourceNote;
  return (
    <div className="space-y-4 text-sm">
      <section className="overflow-hidden rounded-lg border border-rule">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-rule bg-paper px-4 py-3">
          <div className="min-w-0">
            <h3 dir="auto" className="text-base font-semibold wrap-break-word">{title}</h3>
            <p className="text-xs text-lead">{QUESTION_TYPES[q.type as QuestionType]?.label ?? q.type} · {DIFFICULTY[q.difficulty]}</p>
          </div>
          {(content || imageSrc) && (
            <div className="flex items-center rounded-md border border-rule bg-surface" role="group" aria-label="Soru ölçeği">
              <button type="button" aria-label="Küçült" disabled={zoom === 75} onClick={() => setZoom(zoom - 25)} className="size-9 rounded-l-md text-lg hover:bg-mist disabled:opacity-40">−</button>
              <output className="num min-w-12 text-center text-xs">{zoom}%</output>
              <button type="button" aria-label="Büyüt" disabled={zoom === 175} onClick={() => setZoom(zoom + 25)} className="size-9 rounded-r-md text-lg hover:bg-mist disabled:opacity-40">+</button>
            </div>
          )}
        </div>
        {content ? (
          <div className="px-4 py-4 sm:px-5">
            <QuestionView type={q.type} content={content} imageSrc={imageSrc} answer={q.answer} detailZoom={zoom} />
          </div>
        ) : imageSrc ? (
          <div className="overflow-x-auto">
            <CutImage src={imageSrc} alt={`${q.subject} sorusu`} zoom={zoom} />
          </div>
        ) : <p className="px-4 py-4 text-lead">Soru metni veya görseli bulunamadı.</p>}
        <p className="border-t border-rule px-4 py-2 text-[13px]">
          <span className="text-lead">Cevap </span>
          <b dir="auto" className="wrap-break-word">{answerLabel(q.type, q.answer) || "Girilmemiş"}</b>
        </p>
      </section>
      {q.outcome && (q.outcome.code || q.outcome.text) && (
        <p className="text-[13px]">
          <span className="text-lead">Kazanım </span>
          {q.outcome.code && <b>{q.outcome.code} </b>}
          {q.outcome.text}
        </p>
      )}
      {q.agentNote && <AgentNote note={q.agentNote} className="rounded-md px-3 py-2" />}
      {(q.generalPublished || (!q.archived && !q.needsReview && !q.fromPersonal)) && (
        <section className="space-y-2 rounded-md px-3 py-2.5 ring-1 ring-rule">
          <h3 className="text-[13px] font-semibold">Genel paylaşım</h3>
          <PublishControls id={q.id} institutionId={institutionId} mode="publication" general={q.generalPublished} />
        </section>
      )}
      <div className="space-y-2 rounded-md ring-1 ring-rule px-3 py-2.5">
        <label className="block">
          <span className="text-xs text-lead">Çözüm / açıklama</span>
          <textarea dir="auto" className="input min-h-20 resize-y" value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Kitapçıkta “Çözümler” sayfasına basılır." />
        </label>
        <label className="block">
          <span className="text-xs text-lead">Kaynak notu</span>
          <input className="input" maxLength={200} value={sourceNote} onChange={(e) => setSourceNote(e.target.value)} placeholder={q.source ? `Ör. ${q.source.name}${q.page ? `, s. ${q.page}` : ""}` : "Ör. X Yayınları, s. 42"} />
        </label>
        <button type="button" className="btn-primary py-1" disabled={busy || !dirty} onClick={() => onNotes({ explanation, sourceNote })}>Kaydet</button>
      </div>
      {!q.content && <TranscriptEditor key={`${q.id}-${q.transcriptBy}`} q={q} />}
      <SimilarList id={q.id} />
      <h3 className="text-[13px] font-semibold">Kullanım geçmişi</h3>
      {!u ? (
        <p>Bu soru henüz hiçbir sınavda ya da çalışma kağıdında kullanılmadı.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <span><b className="num">{u.exams}</b> sınav</span>
            <span><b className="num">{u.worksheets}</b> çalışma kağıdı</span>
            {u.p !== null && <span><b className="num">%{u.p}</b> doğru · <span className="num">{u.n}</span> öğrenci</span>}
          </div>
          <div className="rounded-md bg-mist/60 px-3 py-2">
            <p>
              Girilen zorluk: <b>{DIFFICULTY[q.difficulty]}</b>
              {u.measured ? (
                <> · sonuçlara göre: <b>{DIFFICULTY[u.measured]}</b></>
              ) : (
                <span className="text-lead"> · ölçülen zorluk için en az 20 öğrencinin sonucu gerekir</span>
              )}
            </p>
            {measured && measured !== q.difficulty && (
              <button type="button" className="btn-secondary mt-2 py-1" disabled={busy} onClick={() => onDifficulty(measured)}>
                Zorluğu “{DIFFICULTY[measured]}” yap
              </button>
            )}
            {u.flag && <p className="mt-1 font-semibold text-red-700">{u.flag} (son sınava göre). Soruyu ve cevap anahtarını kontrol edin.</p>}
          </div>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-xs text-lead">
                <th className="py-1 font-normal">Sınav</th>
                <th className="py-1 font-normal">Gören</th>
                <th className="py-1 text-right font-normal">Sonuç</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70">
              {u.uses.map((x, i) => (
                <tr key={i} className="align-top">
                  <td className="py-1.5 pr-2">
                    <Link href={`/kurum/denemeler/${x.examId}`} className="font-semibold text-graphite hover:underline">{x.name}</Link>
                    <span className="block text-xs text-lead">{fmtDay(x.date)}{x.worksheet ? " · çalışma kağıdı" : ""}</span>
                  </td>
                  <td className="py-1.5 pr-2 text-lead">{x.classes.join(", ") || "—"}</td>
                  <td className="py-1.5 text-right whitespace-nowrap">
                    {x.p !== null ? <>%{x.p} <span className="text-xs text-lead">({x.n})</span></> : <span className="text-xs text-lead">{x.worksheet ? "puanlanmaz" : "sonuç yok"}</span>}
                    {x.flag && <span className="block text-xs text-red-700">{x.flag}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-lead">Gören sınıf: derse bağlı sınavda dersin sınıfı, ayrıca sonucu okunan öğrencilerin sınıfları. Derse bağlanmamış çalışma kağıdının kime dağıtıldığı bilinmez.</p>
        </>
      )}
      <div className="border-t border-rule pt-3">
        <button type="button" className="btn-secondary" disabled={busy} onClick={onArchive}>{q.archived ? "Arşivden çıkar" : "Arşive kaldır"}</button>
        <p className="mt-1 text-xs text-lead">
          {q.archived ? "Arşivdeki soru havuzda ve sınav kurarken görünmez." : "Arşivdeki soru silinmez: havuzda ve sınav kurarken görünmez, eski kitapçıklarda yerinde kalır."}
        </p>
      </div>
    </div>
  );
}
