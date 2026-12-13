"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { gradeLabel, type OutcomeRow } from "@/modules/curriculum";
import { suggestCropOutcomes } from "../outcome-suggestions";
import { cropTranscriptDraft } from "../pdf-crop-text";
import { MAX_OPTIONS, TEXT_LIMITS, type QuestionContent } from "../written";

type Props = {
  image: HTMLCanvasElement;
  initial?: QuestionContent;
  readPdf?: () => Promise<{ text: string; clipped: boolean }>;
  outcomes: OutcomeRow[];
  subject: string;
  grade: string;
  chosenOutcome?: OutcomeRow;
  onAccept: (content: QuestionContent | null, curriculumTopicId?: string | null) => void;
  onClose: () => void;
};

export default function CropTranscriptEditor({ image, initial, readPdf, outcomes, subject, grade, chosenOutcome, onAccept, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const task = useRef<AbortController | null>(null);
  const [imageUrl] = useState(() => image.toDataURL("image/png"));
  const [stem, setStem] = useState(initial?.stem ?? "");
  const [optionsText, setOptionsText] = useState(initial?.options?.join("\n") ?? "");
  const [busy, setBusy] = useState<"pdf" | "ocr" | null>(null);
  const [notice, setNotice] = useState("");
  const options = optionsText.split("\n").map((option) => option.trim()).filter(Boolean);
  const tooLong = stem.trim().length > TEXT_LIMITS.stem || options.some((option) => option.length > TEXT_LIMITS.option);
  const content = { stem: stem.trim(), ...(options.length ? { options } : {}) };
  const canAccept = !busy && content.stem.length > 0 && !tooLong && options.length <= MAX_OPTIONS;
  const suggestions = canAccept ? suggestCropOutcomes(content, outcomes) : [];

  const extract = useCallback(async (kind: "pdf" | "ocr") => {
    task.current?.abort();
    const attempt = new AbortController();
    task.current = attempt;
    setBusy(kind);
    setNotice("");
    try {
      const result = kind === "pdf" && readPdf ? await readPdf() : {
        text: await import("../crop-ocr").then(({ readCropImage }) => readCropImage(image, attempt.signal)),
        clipped: false,
      };
      if (attempt.signal.aborted) return;
      if (!result.text) {
        setNotice(kind === "pdf" ? "Bu kutuda seçilebilir PDF metni bulunamadı. Görselden okumayı deneyebilirsiniz." : "Görselde metin okunamadı. Metni elle yazabilir veya kutuyu yeniden seçebilirsiniz.");
        return;
      }
      const content = cropTranscriptDraft(result.text);
      setStem(content.stem);
      setOptionsText(content.options?.join("\n") ?? "");
      if (result.clipped) setNotice("Kutu sınırındaki bazı satırlar atlanmış olabilir. Taslağı görselle karşılaştırın.");
    } catch {
      if (!attempt.signal.aborted) setNotice(kind === "pdf" ? "PDF metni alınamadı. Görselden okumayı deneyebilirsiniz." : "Görsel okunamadı. Tekrar deneyebilir veya metni elle yazabilirsiniz.");
    } finally {
      if (!attempt.signal.aborted) setBusy(null);
    }
  }, [image, readPdf]);

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    if (!initial && readPdf) void extract("pdf");
    return () => task.current?.abort();
  }, [extract, initial, readPdf]);

  function cancelReading() {
    task.current?.abort();
    setBusy(null);
  }

  return (
    <dialog ref={dialog} aria-labelledby="kesim-metni-baslik" onClose={onClose} className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[46rem] overflow-y-auto rounded-xl border border-rule bg-surface p-4 text-graphite backdrop:bg-black/60 sm:p-5">
      <h2 id="kesim-metni-baslik" className="card-title">Soru metni taslağı</h2>
      <p className="mt-1 text-sm text-lead">Metni kesimle karşılaştırın. Onaylanan metin aramada kullanılır.</p>
      <div className="mt-3 grid items-start gap-4 sm:grid-cols-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl} alt="Seçilen soru kesimi" className="w-full rounded border border-rule bg-white" />
        <div className="space-y-2">
          <label className="block">
            <span className="label">Soru kökü</span>
            <textarea dir="auto" className="input min-h-28 resize-y" value={stem} disabled={!!busy} onChange={(event) => setStem(event.target.value)} />
          </label>
          <label className="block">
            <span className="label">Şıklar <span className="font-normal text-lead">(her satıra bir şık)</span></span>
            <textarea dir="auto" className="input min-h-20 resize-y" value={optionsText} disabled={!!busy} onChange={(event) => setOptionsText(event.target.value)} />
          </label>
          {tooLong && <p className="text-xs text-red-700" role="alert">Soru kökü en fazla {TEXT_LIMITS.stem}, her şık en fazla {TEXT_LIMITS.option} karakter olabilir.</p>}
          {options.length > MAX_OPTIONS && <p className="text-xs text-red-700" role="alert">En fazla {MAX_OPTIONS} şık ekleyebilirsiniz.</p>}
          {notice && <p className="text-sm text-lead" role="status">{notice}</p>}
        </div>
      </div>
      {!busy && content.stem && (
        <section className="mt-4 border-t border-rule pt-3" aria-labelledby="kesim-kazanim-baslik">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h3 id="kesim-kazanim-baslik" className="text-sm font-semibold">Kazanım önerileri</h3>
            {subject && grade && <span className="text-xs text-lead">{subject} · {gradeLabel(grade)}</span>}
          </div>
          {chosenOutcome && <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-lead">
            <span>Seçili kazanım · {chosenOutcome.topic}{chosenOutcome.code ? ` · ${chosenOutcome.code}` : ""}</span>
            <button type="button" className="underline" disabled={!canAccept} onClick={() => onAccept(content, null)}>Öneri seçimini kaldır</button>
          </div>}
          {suggestions.length ? (
            <>
              <p className="mt-1 text-xs text-lead">Seçtiğiniz kazanım metinle birlikte kutuya eklenir.</p>
              <ul className="mt-2 divide-y divide-rule overflow-hidden rounded-md border border-rule">
                {suggestions.map((row) => (
                  <li key={row.id}>
                    <button type="button" className="block w-full px-2.5 py-2 text-left hover:bg-paper focus-visible:bg-paper"
                      aria-label={`Kazanımı seç · ${row.topic}${row.code ? ` · ${row.code}` : ""}`}
                      onClick={() => onAccept(content, row.id)}>
                      <span className="block text-sm font-semibold">{row.topic}{row.code && <span className="ml-2 text-xs font-normal text-lead">{row.code}</span>}</span>
                      {row.outcome && <span className="mt-0.5 block text-xs text-lead">{row.outcome}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : canAccept && (
            <p className="mt-1 text-xs text-lead">
              {!subject || !grade ? "Öneri almak için kaynak bölümünde ders ve düzey seçin."
                : !outcomes.length ? "Bu ders ve düzey için müfredat kaydı yok."
                  : "Soru metnine uyan bir öneri bulunamadı."}
            </p>
          )}
        </section>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {busy ? <>
          <span className="text-sm text-lead" role="status">{busy === "pdf" ? "PDF metni alınıyor…" : "Görsel okunuyor…"}</span>
          <button type="button" className="btn-secondary" onClick={cancelReading}>Durdur</button>
        </> : <button type="button" className="btn-secondary" onClick={() => void extract("ocr")}>{stem.trim() ? "Görselden yeniden oku" : "Görselden oku"}</button>}
        {initial && <button type="button" className="link-danger" disabled={!!busy} onClick={() => onAccept(null)}>Kutudan metni kaldır</button>}
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={() => dialog.current?.close()}>Kapat</button>
          <button type="button" className="btn-primary" disabled={!canAccept}
            onClick={() => onAccept(content)}>Metni kutuya ekle</button>
        </div>
      </div>
    </dialog>
  );
}
