"use client";
import { COGNITIVE_LEVELS } from "@/shared/cognitive";
import { send } from "@/shared/ui/request";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import type { OutcomeRow } from "@/modules/curriculum";
import { ANSWERS, DIFFICULTY, LIMITS, detectQuestions, type Crop, type QuestionMeta, type QuestionOrigin } from "../index";
import { compareCrops, cropSourceNote, parseQuestionNumber, type CropReadingOrder } from "../crop-numbering";
import { cropOutcomeScope } from "../outcome-suggestions";
import { textInPdfCrop } from "../pdf-crop-text";
import type { QuestionContent } from "../written";
import CropTranscriptEditor from "./CropTranscriptEditor";
import CropBatchReview, { type CropBatch } from "./CropBatchReview";

type Box = { id: string; crop: Crop; origin: QuestionOrigin; answer: string; topic: string; number?: string; curriculumTopicId?: string; transcript?: { crop: Crop; content: QuestionContent } };
type Saved = { id: string; page: number; crop: Crop; answer: string; number?: number };
type Handle = "move" | "nw" | "ne" | "sw" | "se";
type Drag = { kind: "draw" | Handle; id: string; start: { x: number; y: number }; orig: Crop };
type ReadPdf = (crop: Crop) => Promise<ReturnType<typeof textInPdfCrop>>;
type TranscriptEdit = { box: Box; image: HTMLCanvasElement; readPdf?: () => ReturnType<ReadPdf> };

/** Sayfa görüntüsünün hedef genişliği (px). Kesimler bu çözünürlükte alınır. */
const RENDER_W = 1700;
const MIN = 0.012;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
let seq = 0;
const newId = () => `b${++seq}`;

const staleTranscript = ({ crop, transcript }: Box) => !!transcript && (
  crop.x !== transcript.crop.x || crop.y !== transcript.crop.y || crop.w !== transcript.crop.w || crop.h !== transcript.crop.h
);

async function loadPdf(url: string): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const response = await fetch(url);
  if (!response.ok) throw new Error("PDF açılamadı.");
  return pdfjs.getDocument({ data: await response.arrayBuffer(), isEvalSupported: false }).promise;
}

export default function CropStudio(props: {
  source: { id: string; name: string; kind: "PDF" | "IMAGE"; files: number };
  saved: Saved[];
  subjects: string[];
  topics: Record<string, string[]>;
  outcomes: OutcomeRow[];
  /** Düzey seçenekleri (yalnız kurumun girdikleri: sınıflar, müfredat, havuz) */
  grades: string[];
}) {
  const { source } = props;
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfRef = useRef<Promise<PDFDocumentProxy> | null>(null);
  const pageText = useRef<{ page: number; read: ReadPdf } | null>(null);

  const [pageCount, setPageCount] = useState(source.kind === "IMAGE" ? source.files : 0);
  const [page, setPage] = useState(1);
  const [rendering, setRendering] = useState(true);
  const [renderedPage, setRenderedPage] = useState(0);
  const [boxes, setBoxes] = useState<Record<number, Box[]>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [sensitivity, setSensitivity] = useState(3);
  const [autoDetect, setAutoDetect] = useState(true);
  const [readingOrder, setReadingOrder] = useState<CropReadingOrder>("left-first");
  const [startNumbers, setStartNumbers] = useState<Record<number, string>>({});
  const [defaults, setDefaults] = useState({ subject: "", topic: "", grade: "", difficulty: 2, level: "", sourceNote: "" });
  const [busy, setBusy] = useState(false);
  const [transcriptEdit, setTranscriptEdit] = useState<TranscriptEdit | null>(null);
  const [batch, setBatch] = useState<CropBatch | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; confirm?: () => void } | null>(null);

  const outcomes = useMemo(() => cropOutcomeScope(props.outcomes, defaults.subject, defaults.grade), [props.outcomes, defaults.subject, defaults.grade]);
  const outcomesById = useMemo(() => new Map(outcomes.map((row) => [row.id, row])), [outcomes]);
  const pageBoxes = useMemo(() => [...(boxes[page] ?? [])].sort((a, b) => compareCrops(a.crop, b.crop, readingOrder)), [boxes, page, readingOrder]);
  const pageSaved = props.saved.filter((s) => s.page === page);
  const unsaved = Object.values(boxes).reduce((n, l) => n + l.length, 0);
  const setPageBoxes = useCallback((fn: (l: Box[]) => Box[]) => setBoxes((b) => ({ ...b, [page]: fn(b[page] ?? []) })), [page]);
  const startNumber = startNumbers[page] ?? "1";
  const firstNumber = parseQuestionNumber(startNumber);
  const invalidStart = firstNumber === undefined || !Number.isSafeInteger(firstNumber + Math.max(0, pageBoxes.length - 1));
  const invalidNumbers = pageBoxes.some((b) => b.number && parseQuestionNumber(b.number) === undefined);
  const stale = pageBoxes.some(staleTranscript);
  const selectedBox = pageBoxes.find((b) => b.id === selected);
  const withoutDraft = pageBoxes.flatMap((box, index) => !box.transcript || staleTranscript(box)
    ? [{ id: box.id, crop: box.crop, label: box.number ? `${box.number}. soru` : `${index + 1}. kutu` }]
    : []);
  const pageReady = !busy && !rendering && renderedPage === page;

  function numberPage() {
    if (!pageReady || drag || invalidStart || firstNumber === undefined) return;
    setPageBoxes((list) => [...list]
      .sort((a, b) => compareCrops(a.crop, b.crop, readingOrder))
      .map((box, index) => ({ ...box, number: String(firstNumber + index) })));
  }

  // Bir kesim veya etiketi değiştiğinde önceki benzerlik onayı geçerli değildir.
  useEffect(() => {
    setMsg((current) => current?.confirm ? null : current);
  }, [pageBoxes, defaults]);

  // Kaydedilmemiş kutu varken sayfadan çıkmadan önce uyar.
  useEffect(() => {
    if (!unsaved) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [unsaved]);

  // Sayfayı tuvale çiz.
  useEffect(() => {
    let cancelled = false;
    let renderTask: RenderTask | undefined;
    pageText.current = null;
    (async () => {
      setRendering(true);
      setMsg(null);
      try {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d", { willReadFrequently: true });
        if (!canvas || !ctx) throw new Error("Tuval hazır değil.");
        if (source.kind === "PDF") {
          if (!pdfRef.current) {
            const loading = loadPdf(`/api/org/question-bank/sources/${source.id}/files/0`);
            pdfRef.current = loading;
            void loading.catch(() => { if (pdfRef.current === loading) pdfRef.current = null; });
          }
          const pdf = await pdfRef.current;
          if (cancelled) return;
          setPageCount(pdf.numPages);
          const p = await pdf.getPage(page);
          if (cancelled) return;
          const scale = Math.min(3, RENDER_W / p.getViewport({ scale: 1 }).width);
          const vp = p.getViewport({ scale });
          canvas.width = Math.round(vp.width);
          canvas.height = Math.round(vp.height);
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          renderTask = p.render({ canvasContext: ctx, viewport: vp });
          await renderTask.promise;
          if (cancelled) return;
          let content: ReturnType<typeof p.getTextContent> | undefined;
          pageText.current = { page, read: async (crop) => {
            content ??= p.getTextContent().catch((error) => { content = undefined; throw error; });
            const { items, styles } = await content;
            return textInPdfCrop(items, styles, vp, crop);
          } };
        } else {
          const img = new Image();
          img.src = `/api/org/question-bank/sources/${source.id}/files/${page - 1}`;
          await img.decode();
          if (cancelled) return;
          const scale = Math.min(1, 2400 / img.naturalWidth);
          canvas.width = Math.round(img.naturalWidth * scale);
          canvas.height = Math.round(img.naturalHeight * scale);
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        }
        if (!cancelled) setRenderedPage(page);
      } catch {
        if (!cancelled) setMsg({ ok: false, text: "Sayfa açılamadı. Dosya bozuk olabilir." });
      } finally {
        if (!cancelled) setRendering(false);
      }
    })();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [page, source.id, source.kind]);

  useEffect(() => () => {
    const pdf = pdfRef.current;
    pdfRef.current = null;
    void pdf?.then((document) => document.destroy()).catch(() => {});
  }, []);

  /** Elle çizilen ve numaralandırılan kutuların dışındaki bölgeleri yeniden tara. */
  const detect = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.width || renderedPage !== page) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const found = detectQuestions(ctx.getImageData(0, 0, canvas.width, canvas.height), { sensitivity });
    const overlaps = (a: Crop, b: Crop) => {
      const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
      const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
      return ix * iy > 0.5 * Math.min(a.w * a.h, b.w * b.h);
    };
    const fresh = found.filter((f) => !pageSaved.some((s) => overlaps(s.crop, f)));
    setPageBoxes((list) => {
      const kept = list.filter((b) => b.origin !== "AUTO" || b.number || b.transcript);
      return [
        ...kept,
        ...fresh.filter((f) => !kept.some((b) => overlaps(b.crop, f))).map((c) => ({ id: newId(), crop: { x: c.x, y: c.y, w: c.w, h: c.h }, origin: "AUTO" as const, answer: "", topic: "" })),
      ];
    });
    setSelected(null);
    if (!fresh.length) setMsg({ ok: false, text: "Bu sayfada yeni soru bulunamadı. Hassasiyeti değiştirin ya da kutuları elle çizin." });
  }, [sensitivity, pageSaved, setPageBoxes, renderedPage, page]);

  // Sayfa ilk kez açıldığında (kutu ve kayıt yoksa) otomatik bul.
  const detectedPages = useRef(new Set<number>());
  useEffect(() => {
    if (renderedPage !== page || rendering || !autoDetect || detectedPages.current.has(page)) return;
    detectedPages.current.add(page);
    if (!(boxes[page]?.length) && !pageSaved.length) detect();
  }, [renderedPage, rendering, autoDetect, page, boxes, pageSaved.length, detect]);

  // Klavye: Delete siler, A–E seçili kutunun cevabı, ←/→ sayfa.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (busy || transcriptEdit || batch) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, select, textarea")) return;
      if (selected && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        setPageBoxes((l) => l.filter((b) => b.id !== selected));
        setSelected(null);
      } else if (selected && /^[a-eA-E]$/.test(e.key) && !e.metaKey && !e.ctrlKey) {
        const a = e.key.toUpperCase();
        setPageBoxes((l) => l.map((b) => (b.id === selected ? { ...b, answer: b.answer === a ? "" : a } : b)));
        // Sıradaki kutuya geç.
        const i = pageBoxes.findIndex((b) => b.id === selected);
        if (pageBoxes[i + 1]) setSelected(pageBoxes[i + 1].id);
      } else if (e.key === "ArrowRight" && page < pageCount) setPage(page + 1);
      else if (e.key === "ArrowLeft" && page > 1) setPage(page - 1);
      else if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, setPageBoxes, pageBoxes, page, pageCount, busy, transcriptEdit, batch]);

  /* --- Fareyle çizme / taşıma / boyutlandırma --- */
  const point = (e: React.PointerEvent) => {
    // İşleyiciler katmanın kendisinde; currentTarget katmandır
    const r = e.currentTarget.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  };

  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0 || !pageReady) return;
    const p = point(e);
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-box]");
    e.currentTarget.setPointerCapture(e.pointerId);
    if (el) {
      const id = el.dataset.box;
      const box = pageBoxes.find((b) => b.id === id);
      if (!id || !box) return;
      setSelected(id);
      setDrag({ kind: ((e.target as HTMLElement).dataset.handle as Handle) ?? "move", id, start: p, orig: box.crop });
    } else {
      const id = newId();
      setPageBoxes((l) => [...l, { id, crop: { x: p.x, y: p.y, w: 0, h: 0 }, origin: "MANUAL", answer: "", topic: "" }]);
      setSelected(id);
      setDrag({ kind: "draw", id, start: p, orig: { x: p.x, y: p.y, w: 0, h: 0 } });
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!drag) return;
    const p = point(e);
    const dx = p.x - drag.start.x;
    const dy = p.y - drag.start.y;
    const o = drag.orig;
    let c: Crop;
    if (drag.kind === "draw") {
      c = { x: Math.min(p.x, drag.start.x), y: Math.min(p.y, drag.start.y), w: Math.abs(dx), h: Math.abs(dy) };
    } else if (drag.kind === "move") {
      c = { ...o, x: clamp(o.x + dx, 0, 1 - o.w), y: clamp(o.y + dy, 0, 1 - o.h) };
    } else {
      let [l, t, r, b] = [o.x, o.y, o.x + o.w, o.y + o.h];
      if (drag.kind.includes("w")) l = clamp(Math.min(l + dx, r - MIN));
      if (drag.kind.includes("e")) r = clamp(Math.max(r + dx, l + MIN));
      if (drag.kind.includes("n")) t = clamp(Math.min(t + dy, b - MIN));
      if (drag.kind.includes("s")) b = clamp(Math.max(b + dy, t + MIN));
      c = { x: l, y: t, w: r - l, h: b - t };
    }
    setPageBoxes((l) => l.map((b) => (b.id === drag.id ? { ...b, crop: c } : b)));
  }

  function onPointerUp() {
    if (drag?.kind === "draw") {
      const b = (boxes[page] ?? []).find((x) => x.id === drag.id);
      if (!b || b.crop.w < MIN || b.crop.h < MIN) {
        setPageBoxes((l) => l.filter((x) => x.id !== drag.id));
        setSelected(null);
      }
    }
    setDrag(null);
  }

  /* --- Kaydetme --- */
  function cropCanvas(c: Crop) {
    const src = canvasRef.current;
    if (!src) throw new Error("crop");
    const out = document.createElement("canvas");
    const sx = Math.round(c.x * src.width);
    const sy = Math.round(c.y * src.height);
    out.width = Math.max(1, Math.round(c.w * src.width));
    out.height = Math.max(1, Math.round(c.h * src.height));
    const ctx = out.getContext("2d");
    if (!ctx) throw new Error("crop");
    ctx.drawImage(src, sx, sy, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }

  function editTranscript(box: Box) {
    if (!pageReady || drag) return;
    try {
      const current = pageText.current;
      setTranscriptEdit({ box, image: cropCanvas(box.crop), readPdf: current?.page === page ? () => current.read(box.crop) : undefined });
    } catch {
      setMsg({ ok: false, text: "Kesim önizlemesi hazırlanamadı." });
    }
  }

  /** confirmed: havuzda aynı görsel varsa kullanıcı "Yine de kaydet" dedi. */
  async function save(confirmed = false) {
    if (!pageReady || drag || invalidNumbers || stale || transcriptEdit || batch) return;
    if (!defaults.subject.trim()) return setMsg({ ok: false, text: "Kaydetmeden önce ders seçin." });
    const list = pageBoxes.slice(0, LIMITS.batch);
    if (!list.length) return;
    setBusy(true);
    setMsg(null);
    const form = new FormData();
    form.set("sourceId", source.id);
    const metas: QuestionMeta[] = list.map((b) => {
      const outcome = b.curriculumTopicId ? outcomesById.get(b.curriculumTopicId) : undefined;
      return {
        page,
        crop: b.crop,
        subject: defaults.subject.trim(),
        topic: outcome?.topic ?? (b.topic.trim() || defaults.topic.trim()),
        curriculumTopicId: outcome?.id,
        grade: defaults.grade,
        difficulty: defaults.difficulty,
        level: defaults.level,
        sourceNote: cropSourceNote(defaults.sourceNote, source.name, page, parseQuestionNumber(b.number ?? "")),
        answer: b.answer,
        origin: b.origin,
        transcript: b.transcript?.content,
      };
    });
    form.set("meta", JSON.stringify(metas));
    if (confirmed) form.set("confirm", "1");
    try {
      for (const b of list) {
        const canvas = cropCanvas(b.crop);
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("crop")), "image/png"));
        form.append("images", blob, "soru.png");
      }
    } catch {
      setBusy(false);
      return setMsg({ ok: false, text: "Görseller hazırlanamadı." });
    }
    const r = await send<{ created: number }>("/api/org/question-bank/questions", "POST", form);
    setBusy(false);
    if (!r.ok && r.confirm) return setMsg({ ok: false, text: r.error, confirm: () => save(true) });
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    const ids = new Set(list.map((b) => b.id));
    setPageBoxes((l) => l.filter((b) => !ids.has(b.id)));
    setSelected(null);
    const missing = list.filter((b) => !b.answer).length;
    setMsg({ ok: true, text: `${r.data.created} soru havuza eklendi.${missing ? ` ${missing} sorunun cevabı boş; havuzdan girebilirsiniz.` : ""}` });
    router.refresh();
  }

  const topicOptions = props.topics[defaults.subject] ?? [];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_330px]">
      {/* Sayfa */}
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <button className="btn-secondary" disabled={busy || page <= 1} onClick={() => setPage(page - 1)} aria-label="Önceki sayfa">‹</button>
          <span className="num text-sm">
            Sayfa{" "}
            <input
              type="number"
              min={1}
              max={pageCount || 1}
              disabled={busy}
              value={page}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (n >= 1 && n <= pageCount) setPage(n);
              }}
              className="input inline-block w-16 py-0.5 text-center"
              aria-label="Sayfa numarası"
            />{" "}
            / {pageCount || "…"}
          </span>
          <button className="btn-secondary" disabled={busy || !pageCount || page >= pageCount} onClick={() => setPage(page + 1)} aria-label="Sonraki sayfa">›</button>
          <span className="ml-auto text-[13px] text-lead">
            {pageSaved.length > 0 && <>{pageSaved.length} kayıtlı · </>}
            {pageBoxes.length} yeni kutu
          </span>
        </div>

        <div
          className={`relative touch-none select-none rounded-md bg-white ring-1 ring-rule ${rendering ? "opacity-50" : ""} ${drag ? "" : "cursor-crosshair"}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <canvas ref={canvasRef} className="block h-auto w-full" />
          {pageSaved.map((s) => (
            <div
              key={s.id}
              className="pointer-events-none absolute border border-emerald-600/70 bg-emerald-500/10"
              style={{ left: `${s.crop.x * 100}%`, top: `${s.crop.y * 100}%`, width: `${s.crop.w * 100}%`, height: `${s.crop.h * 100}%` }}
            >
              <span className="absolute right-0 bottom-full rounded-t bg-emerald-700 px-1 text-[11px] font-semibold text-surface">{s.number ?? "Kayıtlı"}{s.answer && ` · ${s.answer}`}</span>
            </div>
          ))}
          {pageBoxes.map((b) => {
            const sel = b.id === selected;
            const number = parseQuestionNumber(b.number ?? "");
            return (
              <div
                key={b.id}
                data-box={b.id}
                className={`absolute cursor-move border-2 ${sel ? "border-ink bg-ink/10" : b.origin === "AUTO" ? "border-dashed border-graphite/70 bg-graphite/5" : "border-graphite bg-graphite/5"}`}
                style={{ left: `${b.crop.x * 100}%`, top: `${b.crop.y * 100}%`, width: `${b.crop.w * 100}%`, height: `${b.crop.h * 100}%` }}
              >
                {(number !== undefined || b.answer) && (
                  <span className={`num absolute bottom-full -left-0.5 rounded-t px-1.5 text-[12px] font-semibold text-surface ${sel ? "bg-ink" : "bg-graphite"}`}>
                    {number}{number !== undefined && b.answer && " · "}{b.answer}
                  </span>
                )}
                {sel &&
                  (["nw", "ne", "sw", "se"] as const).map((h) => (
                    <span
                      key={h}
                      data-handle={h}
                      className={`absolute size-3 border-2 border-ink bg-white ${h[0] === "n" ? "-top-1.5" : "-bottom-1.5"} ${h[1] === "w" ? "-left-1.5" : "-right-1.5"} ${h === "nw" || h === "se" ? "cursor-nwse-resize" : "cursor-nesw-resize"}`}
                    />
                  ))}
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-lead">
          Boş alana sürükleyerek kutu çizin; kutuyu taşıyın ya da köşesinden boyutlandırın. Seçili kutuda <b>A–E</b> cevabı işaretler ve sıradakine geçer,{" "}
          <b>Delete</b> siler, <b>← →</b> sayfa değiştirir.
        </p>
      </div>

      {/* Yan panel */}
      <aside className="flex flex-col gap-3 lg:sticky lg:top-4 lg:self-start">
        <section className="card p-3">
          <h2 className="mb-2 card-title">Bu kaynaktaki sorular için</h2>
          <div className="grid grid-cols-2 gap-2">
            <label className="col-span-2">
              <span className="label">Ders</span>
              <input className="input" list="qb-subjects" value={defaults.subject} onChange={(e) => setDefaults({ ...defaults, subject: e.target.value })} placeholder="Ör. Matematik" />
            </label>
            <label className="col-span-2">
              <span className="label">Konu</span>
              <input className="input" list="qb-topics" value={defaults.topic} onChange={(e) => setDefaults({ ...defaults, topic: e.target.value })} placeholder="Ör. Üslü sayılar" />
            </label>
            <label>
              <span className="label">Düzey</span>
              <select className="input" value={defaults.grade} onChange={(e) => setDefaults({ ...defaults, grade: e.target.value })}>
                <option value="">—</option>
                {props.grades.map((g) => (
                  <option key={g} value={g}>{/^\d+$/.test(g) ? `${g}. sınıf` : g}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Zorluk</span>
              <select className="input" value={defaults.difficulty} onChange={(e) => setDefaults({ ...defaults, difficulty: Number(e.target.value) })}>
                {Object.entries(DIFFICULTY).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Bilişsel düzey</span>
              <select className="input" value={defaults.level} onChange={(e) => setDefaults({ ...defaults, level: e.target.value })}>
                <option value="">—</option>
                {COGNITIVE_LEVELS.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </label>
            <label className="col-span-full">
              <span className="label">Kaynak notu <span className="font-normal text-lead">(isteğe bağlı)</span></span>
              <input className="input" maxLength={180} value={defaults.sourceNote} onChange={(e) => setDefaults({ ...defaults, sourceNote: e.target.value })} placeholder="Ör. X Yayınları 9. Sınıf Soru Bankası, 2025" />
            </label>
          </div>
          <datalist id="qb-subjects">{props.subjects.map((s) => <option key={s} value={s} />)}</datalist>
          <datalist id="qb-topics">{topicOptions.map((s) => <option key={s} value={s} />)}</datalist>
        </section>

        <section className="card p-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="card-title">Otomatik bul</h2>
            <label className="flex items-center gap-1.5 text-xs text-lead">
              <input type="checkbox" checked={autoDetect} onChange={(e) => setAutoDetect(e.target.checked)} />
              Sayfa açılınca
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs text-lead">
            Az böl
            <input type="range" min={1} max={5} value={sensitivity} onChange={(e) => setSensitivity(Number(e.target.value))} className="flex-1 accent-graphite" aria-label="Bölme hassasiyeti" />
            Çok böl
          </label>
          <button className="btn-secondary mt-2 w-full" disabled={!pageReady || !!drag} onClick={detect}>Bu sayfada yeniden bul</button>
          <p className="mt-1.5 text-xs text-lead">Elle çizilen, numara verilen ve metin eklenen kutular korunur.</p>
        </section>

        <section className="card p-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="card-title">Bu sayfadaki kutular</h2>
            {pageBoxes.length > 0 && (
              <button className="text-xs text-lead hover:text-graphite" disabled={busy} onClick={() => setPageBoxes(() => [])}>Temizle</button>
            )}
          </div>
          {pageBoxes.length > 0 && (
            <div className="mb-2 grid grid-cols-[6rem_minmax(0,1fr)] gap-2 border-b border-rule pb-2">
              <label>
                <span className="label">İlk soru no</span>
                <input
                  className="input num"
                  inputMode="numeric"
                  maxLength={16}
                  value={startNumber}
                  aria-invalid={invalidStart || undefined}
                  disabled={busy}
                  onChange={(e) => {
                    const value = e.currentTarget.value;
                    setStartNumbers((current) => ({ ...current, [page]: value }));
                  }}
                />
              </label>
              <label>
                <span className="label">Okuma sırası</span>
                <select className="input" disabled={busy} value={readingOrder} onChange={(e) => setReadingOrder(e.currentTarget.value as CropReadingOrder)}>
                  <option value="left-first">Önce sol sütun</option>
                  <option value="right-first">Önce sağ sütun</option>
                  <option value="top-down">Yukarıdan aşağı</option>
                </select>
              </label>
              <button type="button" className="btn-secondary col-span-full" disabled={!pageReady || !!drag || invalidStart} onClick={numberPage}>
                Kutuları numaralandır
              </button>
            </div>
          )}
          {invalidNumbers && <p className="mb-1 text-xs text-red-700" role="alert">Soru numarasına pozitif bir tam sayı girin veya alanı boş bırakın.</p>}
          {pageBoxes.length === 0 ? (
            <p className="text-xs text-lead">Kutu yok. Sayfada sürükleyerek çizin.</p>
          ) : (
            <ul className="flex max-h-[42vh] flex-col gap-1 overflow-y-auto">
              {pageBoxes.map((b, i) => (
                <li
                  key={b.id}
                  className={`flex items-center gap-1.5 rounded px-1.5 py-1 ${b.id === selected ? "bg-ink-soft" : "hover:bg-paper"} ${staleTranscript(b) ? "ring-1 ring-amber-500" : ""}`}
                  title={staleTranscript(b) ? "Kesim sınırı değişti. Metni yeniden doğrulayın." : undefined}
                  onClick={() => setSelected(b.id)}
                >
                  <input
                    className="input num w-14 shrink-0 px-1 py-0.5 text-center text-xs font-semibold"
                    inputMode="numeric"
                    maxLength={16}
                    placeholder="No"
                    value={b.number ?? ""}
                    disabled={busy}
                    aria-label={`${i + 1}. kutunun soru numarası`}
                    aria-invalid={!!b.number && parseQuestionNumber(b.number) === undefined ? true : undefined}
                    onChange={(e) => {
                      const number = e.currentTarget.value;
                      setPageBoxes((list) => list.map((box) => (box.id === b.id ? { ...box, number } : box)));
                    }}
                  />
                  <div className="flex gap-0.5" role="group" aria-label={`${i + 1}. soru cevabı`}>
                    {ANSWERS.map((a) => (
                      <button
                        key={a}
                        type="button"
                        disabled={busy}
                        aria-pressed={b.answer === a}
                        onClick={() => setPageBoxes((l) => l.map((x) => (x.id === b.id ? { ...x, answer: x.answer === a ? "" : a } : x)))}
                        className={`size-6 rounded-full border text-[11px] font-semibold ${b.answer === a ? "border-graphite bg-graphite text-surface" : "border-ink/40 text-lead hover:border-graphite"}`}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                  <input
                    className="input min-w-0 flex-1 px-1.5 py-0.5 text-xs"
                    list="qb-topics"
                    placeholder={defaults.topic || "Konu"}
                    value={outcomesById.get(b.curriculumTopicId ?? "")?.topic ?? b.topic}
                    disabled={busy}
                    onChange={(e) => {
                      const topic = e.currentTarget.value;
                      setPageBoxes((l) => l.map((x) => (x.id === b.id ? { ...x, topic, curriculumTopicId: undefined } : x)));
                    }}
                    aria-label={`${i + 1}. soru konusu`}
                  />
                  <button
                    type="button"
                    disabled={busy}
                    className="px-1 text-lead hover:text-red-700"
                    aria-label={`${i + 1}. kutuyu sil`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setPageBoxes((l) => l.filter((x) => x.id !== b.id));
                    }}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          {pageBoxes.length > 0 && <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" className="btn-secondary" disabled={!pageReady || !!drag || !selectedBox} onClick={() => selectedBox && editTranscript(selectedBox)}>
              {selectedBox?.transcript ? "Metni düzenle" : "Metin taslağı"}
            </button>
            {withoutDraft.length > 0 && <button type="button" className="btn-secondary" disabled={!pageReady || !!drag} onClick={() => {
              const current = pageText.current;
              setBatch({ cuts: withoutDraft, image: cropCanvas, readPdf: current?.page === page ? current.read : undefined });
            }}>Sayfanın metinlerini hazırla</button>}
            {!selectedBox && <span className="text-xs text-lead">Önce bir kutu seçin.</span>}
          </div>}
          {stale && <p role="alert" className="mt-2 text-xs text-amber-800">Sarı çerçeveli kutuyu seçip metnini yeniden doğrulayın veya kaldırın.</p>}
          <button className="btn-primary mt-3 w-full" disabled={!pageReady || !!drag || !pageBoxes.length || invalidNumbers || stale} onClick={() => save()}>
            {busy ? "Kaydediliyor…" : `Havuza ekle (${pageBoxes.length} soru)`}
          </button>
          {msg?.confirm ? (
            <div className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-900" role="alert">
              <p>{msg.text}</p>
              <div className="mt-1.5 flex gap-2">
                <button type="button" className="btn-secondary px-2.5 py-1 text-xs" disabled={busy} onClick={msg.confirm}>Yine de kaydet</button>
                <button type="button" className="px-2 py-1 text-xs text-lead hover:text-graphite" onClick={() => setMsg(null)}>Vazgeç</button>
              </div>
            </div>
          ) : (
            msg && <p className={`mt-2 text-xs ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</p>
          )}
          {unsaved > pageBoxes.length && (
            <p className="mt-1 text-xs text-lead">Diğer sayfalarda {unsaved - pageBoxes.length} kaydedilmemiş kutu var.</p>
          )}
        </section>
      </aside>
      {batch && <CropBatchReview batch={batch} outcomes={outcomes} onClose={() => setBatch(null)} onAccept={(approved) => {
        const byId = new Map(approved.map((row) => [row.id, row]));
        setPageBoxes((list) => list.map((box) => {
          const row = byId.get(box.id);
          if (!row) return box;
          return { ...box, transcript: { crop: row.crop, content: row.content }, curriculumTopicId: row.outcomeId };
        }));
        setBatch(null);
      }} />}
      {transcriptEdit && <CropTranscriptEditor image={transcriptEdit.image} initial={transcriptEdit.box.transcript?.content} readPdf={transcriptEdit.readPdf}
        outcomes={outcomes} subject={defaults.subject.trim()} grade={defaults.grade}
        chosenOutcome={staleTranscript(transcriptEdit.box) ? undefined : outcomesById.get(transcriptEdit.box.curriculumTopicId ?? "")}
        onAccept={(content, curriculumTopicId) => {
          setPageBoxes((list) => list.map((box) => box.id === transcriptEdit.box.id ? { ...box,
            transcript: content ? { crop: transcriptEdit.box.crop, content } : undefined,
            curriculumTopicId: content && curriculumTopicId !== null
              ? (curriculumTopicId ?? (!staleTranscript(box) ? box.curriculumTopicId : undefined))
              : undefined,
          } : box));
          setTranscriptEdit(null);
        }} onClose={() => setTranscriptEdit(null)} />}
    </div>
  );
}
