"use client";

import { useEffect, useRef, useState } from "react";
import type { OutcomeRow } from "@/modules/curriculum";
import type { Crop } from "../types";
import { cropTranscriptDraft } from "../pdf-crop-text";
import { suggestCropOutcomes } from "../outcome-suggestions";
import { MAX_OPTIONS, TEXT_LIMITS, type QuestionContent } from "../written";

type Cut = { id: string; crop: Crop; label: string };
export type CropBatch = {
  cuts: Cut[];
  readPdf?: (crop: Crop) => Promise<{ text: string; clipped: boolean }>;
  image: (crop: Crop) => HTMLCanvasElement;
};
export type ApprovedCut = { id: string; crop: Crop; content: QuestionContent; outcomeId?: string };
type Draft = { cut: Cut; stem: string; options: string; include: boolean; outcomeId?: string; note?: string };

export default function CropBatchReview({ batch, outcomes, onAccept, onClose }: {
  batch: CropBatch; outcomes: OutcomeRow[]; onAccept: (rows: ApprovedCut[]) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const abort = useRef<AbortController>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [onlyReview, setOnlyReview] = useState(false);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    const run = new AbortController();
    abort.current = run;
    const rows = new Map<string, Draft>();
    const publish = () => setDrafts((previous) => {
      const edited = new Map(previous.map((row) => [row.cut.id, row]));
      return batch.cuts.flatMap((cut) => edited.get(cut.id) ?? rows.get(cut.id) ?? []);
    });
    const add = (cut: Cut, text: string, note?: string) => {
      if (run.signal.aborted) return;
      const content = cropTranscriptDraft(text);
      const issue = note ?? (!content.stem ? "Metin okunamadı." : undefined);
      rows.set(cut.id, { cut, stem: content.stem, options: content.options?.join("\n") ?? "", include: !issue, note: issue });
      publish();
    };
    void (async () => {
      const missing: Cut[] = [];
      try {
        for (const cut of batch.cuts) {
          run.signal.throwIfAborted();
          const result = await batch.readPdf?.(cut.crop).catch(() => undefined);
          if (result?.text) add(cut, result.text, result.clipped ? "Kutu sınırındaki satırları kontrol edin." : undefined);
          else missing.push(cut);
        }
        if (missing.length) {
          const { withCropOcr } = await import("../crop-ocr");
          await withCropOcr(run.signal, async (read) => {
            for (const cut of missing) {
              run.signal.throwIfAborted();
              const text = await read(batch.image(cut.crop));
              add(cut, text, text ? "Görsel okuma. Metni kesimle karşılaştırın." : "Görselden metin okunamadı.");
            }
          });
        }
      } catch {
        if (!run.signal.aborted) {
          for (const cut of batch.cuts) if (!rows.has(cut.id)) add(cut, "", "Metin alınamadı. Elle yazabilir veya kutuyu yeniden okuyabilirsiniz.");
        }
      } finally {
        if (!run.signal.aborted) setBusy(false);
      }
    })();
    return () => run.abort();
  }, [batch]);

  function update(id: string, patch: Partial<Draft>) {
    setDrafts((rows) => rows.map((row) => row.cut.id === id ? { ...row, ...patch } : row));
  }
  function contentOf(row: Draft): QuestionContent {
    const options = row.options.split("\n").map((line) => line.trim()).filter(Boolean);
    return { stem: row.stem.trim(), ...(options.length ? { options } : {}) };
  }
  const valid = (content: QuestionContent) => !!content.stem && content.stem.length <= TEXT_LIMITS.stem &&
    (content.options?.length ?? 0) <= MAX_OPTIONS && !content.options?.some((line) => line.length > TEXT_LIMITS.option);
  const picked = drafts.flatMap((row) => {
    const content = contentOf(row);
    return row.include && valid(content) ? [{ id: row.cut.id, crop: row.cut.crop, content, outcomeId: row.outcomeId }] : [];
  });
  const invalid = drafts.some((row) => row.include && !valid(contentOf(row)));

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="toplu-kesim" className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-3xl overflow-y-auto rounded-xl border border-rule bg-surface p-4 text-graphite backdrop:bg-black/60">
      <h2 id="toplu-kesim" className="card-title">Sayfanın metin taslakları</h2>
      <div className="my-3 flex flex-wrap items-center gap-3 text-sm">
        <span role="status">{drafts.length} / {batch.cuts.length} kutu hazır{busy ? " · Okunuyor…" : message ? ` · ${message}` : ""}</span>
        {busy && <button type="button" className="btn-secondary" onClick={() => {
          abort.current?.abort();
          setBusy(false);
          setMessage("Okuma durduruldu.");
        }}>Durdur</button>}
        <label className="ml-auto flex items-center gap-2"><input type="checkbox" checked={onlyReview} onChange={(event) => setOnlyReview(event.target.checked)} />Yalnız kontrol gerekenler</label>
      </div>
      <ul className="divide-y divide-rule border-y border-rule">
        {drafts.filter((row) => !onlyReview || row.note).map((row) => {
          const content = contentOf(row);
          const proposals = suggestCropOutcomes(content, outcomes);
          return (
            <li key={row.cut.id} className="py-2">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={row.include} onChange={(event) => update(row.cut.id, { include: event.target.checked })} />{row.cut.label}
                {row.note && <span className="font-normal text-amber-800 dark:text-amber-200">{row.note}</span>}
              </label>
              <details className="mt-1 text-sm">
                <summary className="cursor-pointer break-words text-lead">{content.stem.slice(0, 110) || "Metni ve kesimi aç"}</summary>
                <DraftFields row={row} batch={batch} onChange={update} />
              </details>
              {!!proposals.length && <label className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                Kazanım önerisi
                <select className="input min-w-0 max-w-full" aria-label={`${row.cut.label} kazanımı`} value={row.outcomeId ?? ""} onChange={(event) => update(row.cut.id, { outcomeId: event.target.value || undefined })}>
                  <option value="">Seçiniz</option>
                  {proposals.map((o) => <option key={o.id} value={o.id}>{[o.topic, o.code, o.outcome].filter(Boolean).join(" · ")}</option>)}
                </select>
              </label>}
              {row.include && !valid(content) && <p className="mt-1 text-xs text-red-700">Soru kökü gerekli. Şık sayısını ve metin uzunluğunu kontrol edin.</p>}
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={() => dialog.current?.close()}>Kapat</button>
        <button type="button" className="btn-primary" disabled={busy || !picked.length || invalid} onClick={() => onAccept(picked)}>Seçilen {picked.length} taslağı kutulara ekle</button>
      </div>
    </dialog>
  );
}

function DraftFields({ row, batch, onChange }: { row: Draft; batch: CropBatch; onChange: (id: string, patch: Partial<Draft>) => void }) {
  const [preview, setPreview] = useState("");
  return (
    <div className="mt-2 grid gap-2 sm:grid-cols-2">
      <div>
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- yerel kesim
          <img src={preview} className="max-h-48 rounded border border-rule" alt="Soru kesimi" />
        ) : <button type="button" className="btn-secondary" onClick={() => setPreview(batch.image(row.cut.crop).toDataURL())}>Kesimi göster</button>}
      </div>
      <div className="space-y-2">
        <textarea className="input" aria-label="Soru kökü" value={row.stem} onChange={(event) => onChange(row.cut.id, { stem: event.target.value, outcomeId: undefined })} />
        <textarea className="input" aria-label="Şıklar, her satıra bir şık" value={row.options} onChange={(event) => onChange(row.cut.id, { options: event.target.value, outcomeId: undefined })} />
      </div>
    </div>
  );
}
