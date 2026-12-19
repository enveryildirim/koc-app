"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { send } from "@/shared/ui/request";
import { archiveScan, labelArchivedScans } from "./archive-client";
import { WRONG_FORM } from "./form-code";
import type { FormSpec } from "./layout";
import { MAX_PHOTO_DIM } from "./photo-quality";
import { readPhoto, type PhotoReaderReply } from "./read-photo";
import ScanCamera, { type CameraReading } from "./ScanCamera";
import ScanReview, { type KeyItem } from "./ScanReview";
import type { ScanResult } from "./scan";
import { reviewIssues, scanNumber, type ScanOutcome, type ScanState, type Sheet } from "./session";

export type { KeyItem } from "./ScanReview";

type Props = {
  spec: FormSpec;
  keys: { A: KeyItem[] } & Partial<Record<string, KeyItem[]>>;
  saveUrl: string;
  resultsHref: string;
  students: Record<string, string>;
  existing: Record<string, string>;
  wrongPer: number;
};

type Job = { number: number; image: Blob; fileName: string };
const labels = {
  queued: "Sırada", reading: "Okunuyor", ready: "Kayda hazır",
  review: "Kontrol gerekli", retry: "Tekrar çekilecek", saved: "Kaydedildi", kept: "Kayıtlı sonuç korundu",
};
const issueText = {
  student: "Öğrenci eşleşmesi değişmiş. Öğrenci numarasını kontrol edin.",
  booklet: "Kitapçık kabul edilmedi. Kitapçığı yeniden seçin.",
  answers: "Cevap sayısı veya seçenekler sınavla uyuşmuyor. Formu tekrar okutun.",
  form: WRONG_FORM,
  duplicate: "Bu öğrenciye aynı kayıtta birden fazla form gönderildi.",
};

export default function OmrScanner({ spec, keys, saveUrl, resultsHref, students, existing, wrongPer }: Props) {
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [versions, setVersions] = useState(existing);
  const [retry, setRetry] = useState<number>();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [lastCameraNumber, setLastCameraNumber] = useState<number>();
  const [lastReadNumber, setLastReadNumber] = useState<number>();
  const [selected, setSelected] = useState<number>();
  const [filter, setFilter] = useState<"all" | ScanState>("all");
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");
  const [saveError, setSaveError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const sheetList = useRef<HTMLElement>(null);
  const nextNumber = useRef(1);
  const pending = useRef<Job[]>([]);
  const processing = useRef(false);
  const mounted = useRef(false);
  const previewUrls = useRef(new Map<number, string>());
  const worker = useRef<Worker | null>(null);
  /** Form numarası → optik arşivindeki okuma kimliği (kayıtta son cevaplar eklenir). */
  const archived = useRef(new Map<number, Promise<string | null>>());

  useEffect(() => {
    mounted.current = true;
    const previews = previewUrls.current;
    return () => {
      mounted.current = false;
      for (const url of previews.values()) URL.revokeObjectURL(url);
      previews.clear();
      worker.current?.terminate();
      worker.current = null;
    };
  }, []);

  const studentOptions = useMemo(() => Object.entries(students).sort((a, b) => a[1].localeCompare(b[1], "tr")), [students]);
  const counts = new Map<string, number>();
  for (const sheet of sheets) {
    const number = scanNumber(sheet.studentNo);
    if (number && sheet.status === "done") counts.set(number, (counts.get(number) ?? 0) + 1);
  }
  const booklets = spec.booklets ?? ["A"];
  const queue = sheets.map((sheet) => {
    const issues = sheet.status === "done" ? reviewIssues(sheet, { students, booklets, versions, counts, personal: !!spec.personal }) : [];
    if (sheet.status === "done" && retry === sheet.number) issues.push("Yeni görüntü bekleniyor");
    const state: ScanState = sheet.status === "done" ? (issues.length ? "review" : "ready") : sheet.status;
    return { sheet, issues, state };
  });
  const ready = queue.filter((entry) => entry.state === "ready");
  const totals = queue.reduce((total, entry) => ({ ...total, [entry.state]: total[entry.state] + 1 }), {
    queued: 0, reading: 0, ready: 0, review: 0, retry: 0, saved: 0, kept: 0,
  });
  const current = queue.find(({ sheet }) => sheet.number === selected);
  const toReview = queue.filter(({ state }) => state === "review" || state === "retry");
  const nextReview = toReview.find(({ sheet }) => selected !== undefined && sheet.number > selected) ?? toReview.find(({ sheet }) => sheet.number !== selected);
  const open = current?.sheet;
  const lastRead = queue.find(({ sheet }) => sheet.number === lastReadNumber);
  const status = saveStatus || (lastRead ? `${lastRead.sheet.number}. form · ${labels[lastRead.state]}` : "");
  const lastCamera = queue.find(({ sheet }) => sheet.number === lastCameraNumber);
  const cameraReading: CameraReading | undefined = lastCamera && {
    number: lastCamera.sheet.number,
    state: lastCamera.state,
    label: lastCamera.state === "retry" ? "Okunamadı" : labels[lastCamera.state],
    student: students[scanNumber(lastCamera.sheet.studentNo)],
    detail: lastCamera.issues[0] ?? lastCamera.sheet.error,
  };

  function patch(number: number, value: Partial<Sheet>) {
    setSheets((previous) => previous.map((sheet) => sheet.number === number ? { ...sheet, ...value } : sheet));
  }

  function releasePreview(number: number) {
    const url = previewUrls.current.get(number);
    if (url) URL.revokeObjectURL(url);
    previewUrls.current.delete(number);
  }

  async function processQueue() {
    if (processing.current) return;
    processing.current = true;
    while (mounted.current) {
      const job = pending.current.shift();
      if (!job) break;
      patch(job.number, { status: "reading" });
      setLastReadNumber(job.number);
      let preview: Blob | null = null;
      let size: { width: number; height: number } | undefined;
      const archive = (result: { scan?: ScanResult; error?: string }) => archived.current.set(job.number, archiveScan({
        original: job.image, preview, context: saveUrl, fileName: job.fileName, spec, ...size, ...result,
      }));
      try {
        const canvas = await photoCanvas(job.image);
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("Görüntü işlenemedi.");
        const image = context.getImageData(0, 0, canvas.width, canvas.height);
        size = { width: image.width, height: image.height };
        preview = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
        if (!mounted.current) break;
        if (preview) {
          releasePreview(job.number);
          const url = URL.createObjectURL(preview);
          previewUrls.current.set(job.number, url);
          patch(job.number, { image: { url, width: image.width, height: image.height } });
        }
        const scan = await readInWorker(image);
        archive({ scan });
        if (!mounted.current) break;
        patch(job.number, {
          status: "done",
          scan,
          studentNo: scan.studentNo,
          booklet: booklets.length === 1 ? booklets[0] : scan.booklet,
          answers: scan.questions.map((question) => question.marked),
          reviewed: [],
        });
      } catch (failure) {
        const error = failure instanceof Error ? failure.message : "Form okunamadı.";
        archive({ error });
        if (!mounted.current) break;
        patch(job.number, { status: "retry", error });
      }
    }
    processing.current = false;
  }

  async function readInWorker(image: ImageData) {
    const reply = await new Promise<PhotoReaderReply | null>((resolve) => {
      try {
        const reader = worker.current ?? (worker.current = new Worker(new URL("./read-photo.worker.ts", import.meta.url)));
        reader.onmessage = (event: MessageEvent<PhotoReaderReply>) => resolve(event.data);
        reader.onerror = () => {
          reader.terminate();
          worker.current = null;
          resolve(null);
        };
        reader.postMessage({ image, spec });
      } catch {
        resolve(null);
      }
    });
    if (reply && "error" in reply) throw new Error(reply.error);
    return reply?.scan ?? readPhoto(image, spec);
  }

  function enqueue(images: { fileName: string; image: Blob }[], replace?: number) {
    if (!images.length) return;
    setSaveStatus("");
    const added = images.map(({ fileName, image }, index) => ({
      image, sheet: { number: index === 0 && replace ? replace : nextNumber.current++, fileName, status: "queued", studentNo: "", booklet: "", answers: [], reviewed: [] } satisfies Sheet,
    }));
    if (replace) {
      releasePreview(replace);
      setRetry(undefined);
      setSelected(undefined);
    }
    setSheets((previous) => {
      const changed = new Map(added.map(({ sheet }) => [sheet.number, sheet]));
      const previousNumbers = new Set(previous.map((sheet) => sheet.number));
      return [...previous.map((sheet) => changed.get(sheet.number) ?? sheet), ...added.filter(({ sheet }) => !previousNumbers.has(sheet.number)).map(({ sheet }) => sheet)];
    });
    pending.current.push(...added.map(({ image, sheet }) => ({ image, number: sheet.number, fileName: sheet.fileName })));
    void processQueue();
    return added[0].sheet.number;
  }

  function upload(files: File[], replace?: number) {
    enqueue(files.map((file) => ({ fileName: file.name, image: file })), replace);
  }

  function remove(number: number) {
    releasePreview(number);
    if (retry === number) setRetry(undefined);
    setSheets((previous) => previous.filter((sheet) => sheet.number !== number));
  }

  async function saveReady() {
    if (!ready.length || saving) return;
    setSaving(true);
    setSelected(undefined);
    setSaveError("");
    const result = await send<{ outcomes: ScanOutcome[] }>(saveUrl, "POST", {
      sheets: ready.map(({ sheet }) => ({
        key: String(sheet.number), studentNo: sheet.studentNo, booklet: sheet.booklet, answers: sheet.answers, replace: sheet.replace,
        paperStudentNo: sheet.scan?.studentSource === "id" ? sheet.scan.studentNo : undefined,
        paperCode: sheet.scan?.paperCode,
      })),
    });
    setSaving(false);
    if (!result.ok) return setSaveError(result.error);
    const byId = new Map(result.data.outcomes.map((outcome) => [Number(outcome.key), outcome]));
    const updated = ready.flatMap(({ sheet }) => {
      const outcome = byId.get(sheet.number);
      return outcome && "version" in outcome ? [[scanNumber(sheet.studentNo), outcome.version] as const] : [];
    });
    setVersions((previous) => ({ ...previous, ...Object.fromEntries(updated) }));
    for (const [number, outcome] of byId) {
      if (outcome.status === "saved") releasePreview(number);
    }
    void labelSaved(ready.filter(({ sheet }) => byId.get(sheet.number)?.status === "saved").map(({ sheet }) => sheet));
    setSheets((previous) => previous.map((sheet) => {
      const outcome = byId.get(sheet.number);
      if (!outcome) return sheet;
      if (outcome.status === "saved") return { ...sheet, status: "saved", image: undefined, scan: undefined };
      if (outcome.status === "existing") return { ...sheet, replace: undefined };
      if (outcome.status === "answers" || outcome.status === "form") return { ...sheet, status: "retry", error: issueText[outcome.status] };
      return { ...sheet, error: issueText[outcome.status] };
    }));
    const saved = result.data.outcomes.filter((outcome) => outcome.status === "saved").length;
    setSaveStatus(`${saved} form kaydedildi.${saved < ready.length ? ` Kalan ${ready.length - saved} formu kontrol edin.` : ""}`);
  }

  /** Kaydedilen formların son cevaplarını arşivdeki okumalara ekler (okuyucu için doğru etiket). */
  async function labelSaved(saved: Sheet[]) {
    const items = await Promise.all(saved.map(async (sheet) => {
      const id = await archived.current.get(sheet.number);
      return id ? [{ id, studentNo: sheet.studentNo, booklet: sheet.booklet, answers: sheet.answers }] : [];
    }));
    await labelArchivedScans(items.flat());
  }

  function openCamera(number?: number) {
    setRetry(number);
    setLastCameraNumber(undefined);
    setCameraOpen(true);
  }

  function closeCamera(review: boolean) {
    setCameraOpen(false);
    setRetry(undefined);
    if (review) {
      setFilter("all");
      requestAnimationFrame(() => sheetList.current?.focus());
    }
  }

  const visible = queue.filter((entry) => filter === "all" || filter === entry.state);
  const filters = ["ready", "review", "retry", "saved", "kept"] as const;

  return (
    <div className="space-y-3">
      <section aria-label="Optik okutma" className="card px-4 py-3">
        <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(event) => {
          upload(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = "";
        }} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-primary min-h-11" disabled={saving} onClick={() => openCamera()}>Kamerayla okut</button>
          <button type="button" className="btn-secondary min-h-11" disabled={saving} onClick={() => fileInput.current?.click()}>Dosya yükle</button>
        </div>
        <p className={status ? "mt-2 text-sm text-lead" : "sr-only"} role="status">{status}</p>
      </section>
      {cameraOpen && <ScanCamera
        reading={cameraReading} retry={retry} totals={totals} hasSheets={sheets.length > 0}
        onCapture={(image, replace) => setLastCameraNumber(enqueue([{ fileName: "Kamera görüntüsü", image }], replace))}
        onFiles={upload}
        onSkipRetry={() => { setRetry(undefined); setLastCameraNumber(undefined); }}
        onClose={closeCamera}
      />}
      {sheets.length > 0 && (
        <section ref={sheetList} tabIndex={-1} className="card scroll-mt-16" aria-label="Okutulan formlar">
          <div className="flex flex-wrap items-center gap-1 border-b border-rule px-3 py-2">
            {([{ key: "all", title: "Tümü", count: sheets.length }, ...filters.filter((key) => totals[key] || filter === key).map((key) => ({ key, title: labels[key], count: totals[key] }))] as const).map(({ key, title, count }) => (
              <button type="button" key={key} aria-pressed={filter === key} className={`btn min-h-8 px-2.5 py-1 text-xs ${filter === key ? "bg-mist text-graphite" : "text-lead hover:bg-paper"}`} onClick={() => setFilter(key)}>{title} <span className="num">{count}</span></button>
            ))}
            {totals.queued + totals.reading > 0 && <span className="px-1 text-sm text-lead">{totals.queued + totals.reading} form işleniyor</span>}
          </div>
          {visible.length === 0 && <p className="px-4 py-5 text-sm text-lead">Bu durumda form yok.</p>}
          <ol className="divide-y divide-rule">
            {visible.map(({ sheet, state, issues }) => (
              <li key={sheet.number} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 px-4 py-2 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
                <span className="num min-w-7 pt-1 text-sm font-semibold text-lead">{sheet.number}.</span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold" title={sheet.fileName}>{students[scanNumber(sheet.studentNo)] ?? sheet.fileName}</p>
                  <p className={state === "retry" || state === "review" ? "mt-0.5 text-xs text-amber-800 dark:text-amber-300" : "mt-0.5 text-xs text-lead"}>{issues.length ? issues.join(" · ") : sheet.error || labels[state]}</p>
                </div>
                <div className="col-start-2 flex flex-wrap items-center gap-2 sm:col-start-auto">
                  {state === "retry" && <button type="button" className="btn-secondary" disabled={saving} onClick={() => openCamera(sheet.number)}>Tekrar çek</button>}
                  {(["ready", "review"].includes(state) || (state === "retry" && sheet.image)) && <button type="button" className="btn-secondary" disabled={saving} onClick={() => setSelected(sheet.number)}>İncele<span className="sr-only"> · {sheet.number}. form</span></button>}
                  {state === "kept" && <button type="button" className="btn-secondary" disabled={saving} onClick={() => patch(sheet.number, { status: "done" })}>Geri al<span className="sr-only"> · {sheet.number}. form</span></button>}
                  {state !== "saved" && state !== "queued" && state !== "reading" && <button type="button" className="link-danger" disabled={saving} onClick={() => remove(sheet.number)}>Kaldır<span className="sr-only"> · {sheet.number}. form</span></button>}
                </div>
              </li>
            ))}
          </ol>
          <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-b-lg border-t border-rule bg-surface px-4 py-3">
            {totals.saved > 0 ? <Link href={resultsHref} className="text-sm font-semibold underline">Sonuçları görüntüle</Link> : <span className="text-sm text-lead">{ready.length} form kayda hazır</span>}
            <div className="flex flex-wrap gap-2">
              {toReview.length > 0 && <button type="button" className={ready.length ? "btn-secondary" : "btn-primary"} disabled={saving} onClick={() => setSelected(toReview[0].sheet.number)}>Kontrole başla</button>}
              {(ready.length > 0 || saving) && <button type="button" className="btn-primary" disabled={saving} onClick={saveReady}>{saving ? "Kaydediliyor…" : `${ready.length} formu kaydet`}</button>}
            </div>
            {saveError && <p role="alert" className="w-full text-sm text-red-700 dark:text-red-300">{saveError}</p>}
          </div>
        </section>
      )}
      {open && <ScanReview key={open.number} sheet={open} spec={spec} keyItems={keys[open.booklet] ?? keys.A}
        students={studentOptions} version={versions[scanNumber(open.studentNo)]} duplicate={(counts.get(scanNumber(open.studentNo)) ?? 0) > 1} wrongPer={wrongPer}
        ready={current?.state === "ready"} nextNumber={nextReview?.sheet.number} onNext={() => setSelected(nextReview?.sheet.number)}
        onKeep={() => { patch(open.number, { status: "kept", replace: undefined }); setSelected(nextReview?.sheet.number); }}
        onEdit={(update) => patch(open.number, { error: undefined, ...update })} onClose={() => setSelected(undefined)}
        onRetry={() => { setSelected(undefined); openCamera(open.number); }} />}
    </div>
  );
}

async function photoCanvas(file: Blob) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error("Görüntü açılamadı. JPEG veya PNG olarak tekrar yükleyin."); });
    const scale = Math.min(1, MAX_PHOTO_DIM / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Görüntü işlenemedi.");
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}
