"use client";
import { send } from "@/shared/ui/request";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ANSWERS, DIFFICULTY, LIMITS, detectQuestions, type Crop, type QuestionMeta, type QuestionOrigin } from "../index";
import { applyTopicDown, compareCrops, cropSourceNote, parseQuestionNumber, reorderAndRenumber, type CropReadingOrder } from "../crop-numbering";
import { autoDetectSummary, suggestionsByPage, type AutoDetectStatus } from "../auto-detect";
import SubjectSelect from "./SubjectSelect";
import SelectOrNew from "@/shared/ui/SelectOrNew";

/** review / notes: soru bulucunun şüphesi (kırmızı kutu) ve sebepleri. */
type Box = { id: string; crop: Crop; origin: QuestionOrigin; answer: string; topic: string; difficulty?: number; number?: string; review?: boolean; notes?: string[] };
type Saved = { id: string; page: number; crop: Crop; answer: string; number?: number };
type Handle = "move" | "nw" | "ne" | "sw" | "se";
type Drag = { kind: "draw" | Handle; id: string; start: { x: number; y: number }; orig: Crop };

/** Sayfa görüntüsünün hedef genişliği (px). Kesimler bu çözünürlükte alınır. */
const RENDER_W = 1700;
const MIN = 0.012;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const overlaps = (a: Crop, b: Crop) => {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return ix * iy > 0.5 * Math.min(a.w * a.h, b.w * b.h);
};
/** Basit bulmanın, kullanıcının dokunmadığı kutuları: soru bulucunun önerisiyle değiştirilebilir. */
const onlyPlainAuto = (list: Box[]) => list.every((b) => b.origin === "AUTO" && !b.number && b.review === undefined);
let seq = 0;
const newId = () => `b${++seq}`;

type PdfDoc = { numPages: number; getPage(n: number): Promise<PdfPage> };
type PdfPage = {
  getViewport(o: { scale: number }): { width: number; height: number };
  render(o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }): { promise: Promise<void> };
};

async function loadPdf(url: string): Promise<PdfDoc> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const data = await (await fetch(url)).arrayBuffer();
  return (await pdfjs.getDocument({ data, isEvalSupported: false }).promise) as unknown as PdfDoc;
}

export default function CropStudio(props: {
  source: { id: string; name: string; kind: "PDF" | "IMAGE"; files: number };
  saved: Saved[];
  subjects: string[];
  topics: Record<string, string[]>;
  /** Düzey seçenekleri (yalnız kurumun girdikleri: sınıflar, müfredat, havuz) */
  grades: string[];
}) {
  const { source } = props;
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfRef = useRef<PdfDoc | null>(null);
  const addPagesRef = useRef<HTMLInputElement>(null);
  const dragHandleIdRef = useRef<string | null>(null);

  const [pageCount, setPageCount] = useState(source.kind === "IMAGE" ? source.files : 0);
  const [page, setPage] = useState(1);
  const [rendering, setRendering] = useState(true);
  const [renderedPage, setRenderedPage] = useState(0);
  const [boxes, setBoxes] = useState<Record<number, Box[]>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [dragRowIdx, setDragRowIdx] = useState<number | null>(null);
  const [dropRowIdx, setDropRowIdx] = useState<number | null>(null);
  const [sensitivity, setSensitivity] = useState(3);
  const [autoDetect, setAutoDetect] = useState(true);
  const [readingOrder, setReadingOrder] = useState<CropReadingOrder>("left-first");
  const [startNumbers, setStartNumbers] = useState<Record<number, string>>({});
  const [defaults, setDefaults] = useState({ subject: "", topic: "", grade: "", difficulty: 2, level: "", sourceNote: "" });
  const [defaultsOpen, setDefaultsOpen] = useState(true);
  const [detectOpen, setDetectOpen] = useState(false);
  const [addingPages, setAddingPages] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; confirm?: () => void } | null>(null);
  const [auto, setAuto] = useState<AutoDetectStatus | null>(null);
  // Artınca soru bulucu yeniden denenir ve durumu baştan yoklanır.
  const [autoAttempt, setAutoAttempt] = useState(0);
  const suggestions = useMemo(() => (auto?.state === "done" ? suggestionsByPage(auto.result) : null), [auto]);

  // Kutu sırası kullanıcının düzenlediği sırayı korur; otomatik bul / okuma sırası değişikliği / numaralandırmada koordinata göre dizilir.
  const pageBoxes = useMemo(() => boxes[page] ?? [], [boxes, page]);
  const pageSaved = props.saved.filter((s) => s.page === page);
  const unsaved = Object.values(boxes).reduce((n, l) => n + l.length, 0);
  const setPageBoxes = useCallback((fn: (l: Box[]) => Box[]) => setBoxes((b) => ({ ...b, [page]: fn(b[page] ?? []) })), [page]);
  const startNumber = startNumbers[page] ?? "1";
  const firstNumber = parseQuestionNumber(startNumber);
  const invalidStart = firstNumber === undefined || !Number.isSafeInteger(firstNumber + Math.max(0, pageBoxes.length - 1));
  const invalidNumbers = pageBoxes.some((b) => b.number && parseQuestionNumber(b.number) === undefined);
  const pageReady = !busy && !rendering && !addingPages && renderedPage === page;

  function changeReadingOrder(order: CropReadingOrder) {
    setReadingOrder(order);
    setPageBoxes((list) => [...list].sort((a, b) => compareCrops(a.crop, b.crop, order)));
  }

  function numberPage() {
    if (!pageReady || drag || invalidStart || firstNumber === undefined) return;
    setPageBoxes((list) =>
      [...list]
        .sort((a, b) => compareCrops(a.crop, b.crop, readingOrder))
        .map((box, index) => ({ ...box, number: String(firstNumber + index) })),
    );
  }

  function moveRow(from: number, to: number) {
    setPageBoxes((list) => reorderAndRenumber(list, from, to, firstNumber ?? 1));
  }

  async function appendPages(fileList: FileList | null) {
    const incoming = [...(fileList ?? [])];
    if (!incoming.length || source.kind !== "IMAGE") return;
    if (pageCount + incoming.length > LIMITS.maxImages) {
      return setMsg({ ok: false, text: `Bir kaynağa en fazla ${LIMITS.maxImages} resim eklenebilir (şu an ${pageCount} sayfa var).` });
    }
    if (incoming.reduce((n, f) => n + f.size, 0) > LIMITS.requestMB * 1024 * 1024) {
      return setMsg({ ok: false, text: `Seçilen dosyalar toplam ${LIMITS.requestMB} MB'ı geçiyor.` });
    }
    setAddingPages(true);
    setMsg(null);
    const form = new FormData();
    [...incoming].sort((a, b) => a.name.localeCompare(b.name, "tr", { numeric: true })).forEach((f) => form.append("files", f));
    const r = await send<{ files: number; firstAddedPage: number }>(`/api/org/question-bank/sources/${source.id}/files`, "POST", form);
    setAddingPages(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setPageCount(r.data.files);
    setPage(r.data.firstAddedPage);
    setMsg({ ok: true, text: `${incoming.length} yeni sayfa eklendi.` });
    router.refresh();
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
    (async () => {
      setRendering(true);
      setMsg(null);
      try {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d", { willReadFrequently: true });
        if (!canvas || !ctx) throw new Error("Tuval hazır değil.");
        if (source.kind === "PDF") {
          pdfRef.current ??= await loadPdf(`/api/org/question-bank/sources/${source.id}/files/0`);
          if (cancelled) return;
          setPageCount(pdfRef.current.numPages);
          const p = await pdfRef.current.getPage(page);
          const scale = Math.min(3, RENDER_W / p.getViewport({ scale: 1 }).width);
          const vp = p.getViewport({ scale });
          canvas.width = Math.round(vp.width);
          canvas.height = Math.round(vp.height);
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await p.render({ canvasContext: ctx, viewport: vp }).promise;
        } else {
          const img = new Image();
          img.src = `/api/org/question-bank/sources/${source.id}/files/${page - 1}`;
          await img.decode();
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
    };
  }, [page, source.id, source.kind]);

  /** Elle çizilen ve numaralandırılan kutuların dışındaki bölgeleri yeniden tara. */
  const detect = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.width || renderedPage !== page) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const found = detectQuestions(ctx.getImageData(0, 0, canvas.width, canvas.height), { sensitivity });
    const fresh = found.filter((f) => !pageSaved.some((s) => overlaps(s.crop, f)));
    setPageBoxes((list) => {
      const kept = list.filter((b) => b.origin !== "AUTO" || b.number);
      return [
        ...kept,
        ...fresh.filter((f) => !kept.some((b) => overlaps(b.crop, f))).map((c) => ({ id: newId(), crop: { x: c.x, y: c.y, w: c.w, h: c.h }, origin: "AUTO" as const, answer: "", topic: "" })),
      ].sort((a, b) => compareCrops(a.crop, b.crop, readingOrder));
    });
    setSelected(null);
    if (!fresh.length) setMsg({ ok: false, text: "Bu sayfada yeni soru bulunamadı. Hassasiyeti değiştirin ya da kutuları elle çizin." });
  }, [sensitivity, pageSaved, setPageBoxes, renderedPage, page, readingOrder]);

  // Soru bulucu (sunucu): PDF'te durumu yokla; çalışıyorsa sonuç gelene kadar tekrar sor.
  useEffect(() => {
    if (source.kind !== "PDF") return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const url = `/api/org/question-bank/sources/${source.id}/auto-detect`;
    const poll = async (retry = false) => {
      const r = await (retry ? send<AutoDetectStatus>(`${url}/retry`, "POST") : send<AutoDetectStatus>(url, "GET"));
      if (cancelled) return;
      if (!r.ok) return setAuto({ state: "failed", error: r.error });
      setAuto(r.data);
      if (r.data.state === "running") timer = setTimeout(() => poll(), 5000);
    };
    poll(autoAttempt > 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [source.id, source.kind, autoAttempt]);

  /** Soru bulucunun bir sayfa için önerdiği kutular (önceden kaydedilmiş kesimlerle çakışanlar hariç). */
  const suggestedBoxes = useCallback(
    (pg: number): Box[] =>
      (suggestions?.[pg] ?? [])
        .filter((s) => !props.saved.some((saved) => saved.page === pg && overlaps(saved.crop, s.crop)))
        .map((s) => ({ id: newId(), crop: s.crop, origin: "AUTO" as const, answer: s.answer, topic: "", number: s.number, review: s.review, notes: s.notes })),
    [suggestions, props.saved],
  );

  // Sonuç geç gelirse: basit bulmanın dokunulmamış kutularını soru bulucunun önerisiyle değiştir.
  useEffect(() => {
    if (!suggestions) return;
    setBoxes((all) => {
      let changed = false;
      const next = { ...all };
      for (const [pg, list] of Object.entries(all)) {
        const fresh = suggestedBoxes(Number(pg));
        if (list.length && fresh.length && onlyPlainAuto(list)) {
          next[Number(pg)] = fresh;
          changed = true;
        }
      }
      return changed ? next : all;
    });
  }, [suggestions, suggestedBoxes]);

  // Sayfa ilk kez açıldığında (kutu ve kayıt yoksa): soru bulucunun önerisi, yoksa basit bulma.
  // PDF'te önce soru bulucunun durumu beklenir. Belgede soru bulduysa önermediği sayfa (kapak, cevap anahtarı) boş kalır.
  const detectedPages = useRef(new Set<number>());
  const autoFoundAny = !!suggestions && Object.keys(suggestions).length > 0;
  useEffect(() => {
    if (renderedPage !== page || rendering || !autoDetect || detectedPages.current.has(page)) return;
    if (source.kind === "PDF" && auto === null) return;
    detectedPages.current.add(page);
    if (boxes[page]?.length) return;
    const fresh = suggestedBoxes(page);
    if (fresh.length) setPageBoxes(() => fresh);
    else if (!pageSaved.length && !autoFoundAny) detect();
  }, [renderedPage, rendering, autoDetect, page, boxes, pageSaved.length, detect, suggestedBoxes, setPageBoxes, source.kind, auto, autoFoundAny]);

  // Klavye: Delete siler, A–E cevap, 1–3 zorluk, ↑/↓ kutu seç, Alt+↑/↓ kutu taşı, ←/→ sayfa.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (busy) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, select, textarea")) return;
      if (selected && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        setPageBoxes((l) => l.filter((b) => b.id !== selected));
        setSelected(null);
      } else if (selected && /^[a-eA-E]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const a = e.key.toUpperCase();
        setPageBoxes((l) => l.map((b) => (b.id === selected ? { ...b, answer: b.answer === a ? "" : a } : b)));
        // Sıradaki kutuya geç.
        const i = pageBoxes.findIndex((b) => b.id === selected);
        if (pageBoxes[i + 1]) setSelected(pageBoxes[i + 1].id);
      } else if (selected && /^[1-3]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const d = Number(e.key);
        setPageBoxes((l) => l.map((b) => (b.id === selected ? { ...b, difficulty: d } : b)));
      } else if (selected && e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        const i = pageBoxes.findIndex((b) => b.id === selected);
        const target = e.key === "ArrowUp" ? i - 1 : i + 1;
        if (i >= 0 && target >= 0 && target < pageBoxes.length) {
          setPageBoxes((l) => reorderAndRenumber(l, i, target, firstNumber ?? 1));
        }
      } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && pageBoxes.length > 0 && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        const i = pageBoxes.findIndex((b) => b.id === selected);
        const nextIdx = e.key === "ArrowDown" ? (i < 0 ? 0 : Math.min(pageBoxes.length - 1, i + 1)) : (i < 0 ? pageBoxes.length - 1 : Math.max(0, i - 1));
        setSelected(pageBoxes[nextIdx].id);
      } else if (e.key === "ArrowRight" && page < pageCount) setPage(page + 1);
      else if (e.key === "ArrowLeft" && page > 1) setPage(page - 1);
      else if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, setPageBoxes, pageBoxes, page, pageCount, busy, firstNumber]);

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
  function cropBlob(c: Crop) {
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
    return new Promise<Blob>((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error("crop"))), "image/png"));
  }

  /** confirmed: havuzda aynı görsel varsa kullanıcı "Yine de kaydet" dedi. */
  async function save(confirmed = false) {
    if (!pageReady || drag || invalidNumbers) return;
    if (!defaults.subject.trim()) return setMsg({ ok: false, text: "Kaydetmeden önce ders seçin." });
    const list = pageBoxes.slice(0, LIMITS.batch);
    if (!list.length) return;
    setBusy(true);
    setMsg(null);
    const form = new FormData();
    form.set("sourceId", source.id);
    const metas: QuestionMeta[] = list.map((b) => ({
      page,
      crop: b.crop,
      subject: defaults.subject.trim(),
      topic: b.topic.trim() || defaults.topic.trim(),
      grade: defaults.grade,
      difficulty: b.difficulty ?? defaults.difficulty,
      level: defaults.level,
      sourceNote: cropSourceNote(defaults.sourceNote, source.name, page, parseQuestionNumber(b.number ?? "")),
      answer: b.answer,
      origin: b.origin,
    }));
    form.set("meta", JSON.stringify(metas));
    if (confirmed) form.set("confirm", "1");
    try {
      for (const b of list) form.append("images", await cropBlob(b.crop), "soru.png");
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

  const topicOptions = useMemo(() => props.topics[defaults.subject] ?? [], [props.topics, defaults.subject]);
  const quickTopics = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const push = (t: string) => {
      const s = t.trim();
      if (!s || seen.has(s)) return;
      seen.add(s);
      out.push(s);
    };
    Object.values(boxes).forEach((list) => list.forEach((b) => push(b.topic)));
    push(defaults.topic);
    topicOptions.forEach(push);
    return out.slice(0, 6);
  }, [boxes, defaults.topic, topicOptions]);

  const diffShort = (d: number) => (d === 1 ? "K" : d === 3 ? "Z" : "O");
  const diffPillClass = (d: number, custom: boolean) => {
    if (d === 1) return custom ? "border-emerald-500 bg-emerald-600 text-white" : "border-emerald-500/60 text-emerald-700";
    if (d === 3) return custom ? "border-orange-500 bg-orange-600 text-white" : "border-orange-500/60 text-orange-700";
    return custom ? "border-graphite bg-graphite text-surface" : "border-ink/35 text-lead";
  };
  const nextDiff = (d: number) => (d === 1 ? 2 : d === 2 ? 3 : 1);

  const defaultsSummary = [
    defaults.subject.trim() || "Ders seçilmedi",
    defaults.grade ? (/^\d+$/.test(defaults.grade) ? `${defaults.grade}. sınıf` : defaults.grade) : "",
    DIFFICULTY[defaults.difficulty],
    defaults.topic.trim(),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
      {/* Sayfa */}
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <button className="btn-secondary" disabled={busy || addingPages || page <= 1} onClick={() => setPage(page - 1)} aria-label="Önceki sayfa">‹</button>
          <span className="num text-sm">
            Sayfa{" "}
            <input
              type="number"
              min={1}
              max={pageCount || 1}
              disabled={busy || addingPages}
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
          <button className="btn-secondary" disabled={busy || addingPages || !pageCount || page >= pageCount} onClick={() => setPage(page + 1)} aria-label="Sonraki sayfa">›</button>
          {source.kind === "IMAGE" && (
            <>
              <button
                type="button"
                className="btn-secondary py-1 text-xs"
                disabled={busy || addingPages || pageCount >= LIMITS.maxImages}
                onClick={() => addPagesRef.current?.click()}
              >
                {addingPages ? "Ekleniyor…" : "+ Sayfa ekle"}
              </button>
              <input
                ref={addPagesRef}
                type="file"
                className="hidden"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={(e) => {
                  appendPages(e.target.files);
                  e.target.value = "";
                }}
              />
            </>
          )}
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
                className={`absolute cursor-move border-2 ${sel ? "border-ink bg-ink/10" : b.review ? "border-red-600 bg-red-500/10" : b.origin === "AUTO" ? "border-dashed border-graphite/70 bg-graphite/5" : "border-graphite bg-graphite/5"}`}
                style={{ left: `${b.crop.x * 100}%`, top: `${b.crop.y * 100}%`, width: `${b.crop.w * 100}%`, height: `${b.crop.h * 100}%` }}
              >
                {(number !== undefined || b.answer || (b.difficulty !== undefined && b.difficulty !== defaults.difficulty)) && (
                  <span className={`num absolute bottom-full -left-0.5 rounded-t px-1.5 text-[12px] font-semibold text-surface ${sel ? "bg-ink" : b.review ? "bg-red-700" : "bg-graphite"}`}>
                    {[
                      number !== undefined ? String(number) : "",
                      b.answer,
                      b.difficulty !== undefined && b.difficulty !== defaults.difficulty ? diffShort(b.difficulty) : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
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
          <b>1–3</b> zorluk (Kolay/Orta/Zor), <b>↑ ↓</b> kutu değiştirir, <b>Alt + ↑ ↓</b> sırayı taşır, <b>Delete</b> siler, <b>← →</b> sayfa değiştirir.
        </p>
      </div>

      {/* Yan panel (C — Hibrit) */}
      <aside className="flex flex-col gap-2.5 lg:sticky lg:top-4 lg:self-start">
        <section className="card p-3">
          <button
            type="button"
            onClick={() => setDefaultsOpen((o) => !o)}
            className="flex w-full items-center justify-between gap-2 text-left"
            aria-expanded={defaultsOpen}
          >
            <div className="min-w-0">
              <h2 className="card-title">Bu kaynaktaki sorular için</h2>
              {!defaultsOpen && (
                <p className={`mt-0.5 truncate text-xs ${defaults.subject.trim() ? "text-lead" : "text-amber-700"}`}>{defaultsSummary}</p>
              )}
            </div>
            <span className="shrink-0 text-xs text-lead">{defaultsOpen ? "Daralt ▴" : "Düzenle ▾"}</span>
          </button>
          {defaultsOpen && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="col-span-2">
                <span className="label">Ders</span>
                <SubjectSelect value={defaults.subject} onChange={(subject) => setDefaults({ ...defaults, subject })} subjects={props.subjects} />
              </label>
              <label className="col-span-2">
                <span className="label">Varsayılan konu</span>
                <SelectOrNew value={defaults.topic} onChange={(topic) => setDefaults({ ...defaults, topic })} options={topicOptions} empty="Seçin (isteğe bağlı)" newLabel="Listede olmayan konu yaz" placeholder="Ör. Üslü sayılar" />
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
                <span className="label">Varsayılan zorluk</span>
                <select className="input" value={defaults.difficulty} onChange={(e) => setDefaults({ ...defaults, difficulty: Number(e.target.value) })}>
                  {Object.entries(DIFFICULTY).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="col-span-full">
                <span className="label">Kaynak notu <span className="font-normal text-lead">(isteğe bağlı)</span></span>
                <input className="input" maxLength={180} value={defaults.sourceNote} onChange={(e) => setDefaults({ ...defaults, sourceNote: e.target.value })} placeholder="Ör. X Yayınları 9. Sınıf Soru Bankası, 2025" />
              </label>
            </div>
          )}
        </section>

        <section className="card p-3">
          <button
            type="button"
            onClick={() => setDetectOpen((o) => !o)}
            className="flex w-full items-center justify-between gap-2 text-left"
            aria-expanded={detectOpen}
          >
            <span className="card-title">Otomatik bul <span className="text-xs font-normal text-lead">· Hassasiyet {sensitivity}</span></span>
            <span className="shrink-0 text-xs text-lead">{detectOpen ? "▴" : "▾"}</span>
          </button>
          {auto && auto.state !== "off" && (
            <p className={`mt-1.5 text-xs ${auto.state === "failed" ? "text-amber-700" : "text-lead"}`} role="status">
              {auto.state === "running"
                ? "Soru bulucu PDF'i inceliyor (taranmış PDF'te birkaç dakika sürebilir). Bu sırada basit bulma kullanılıyor."
                : auto.state === "failed"
                  ? `${auto.error} Basit bulma kullanılıyor.`
                  : autoDetectSummary(auto.result)}
              {auto.state === "failed" && (
                <button
                  type="button"
                  className="ml-1 font-medium underline"
                  onClick={() => {
                    setAuto({ state: "running" });
                    setAutoAttempt((n) => n + 1);
                  }}
                >
                  Yeniden dene
                </button>
              )}
            </p>
          )}
          {detectOpen && (
            <div className="mt-2">
              <label className="mb-2 flex items-center gap-1.5 text-xs text-lead">
                <input type="checkbox" checked={autoDetect} onChange={(e) => setAutoDetect(e.target.checked)} />
                Sayfa açılınca otomatik bul
              </label>
              <label className="flex items-center gap-2 text-xs text-lead">
                Az böl
                <input type="range" min={1} max={5} value={sensitivity} onChange={(e) => setSensitivity(Number(e.target.value))} className="flex-1 accent-graphite" aria-label="Bölme hassasiyeti" />
                Çok böl
              </label>
              {suggestions?.[page]?.length ? (
                <button
                  className="btn-secondary mt-2 w-full"
                  disabled={!pageReady || !!drag}
                  onClick={() => {
                    setPageBoxes(() => suggestedBoxes(page));
                    setSelected(null);
                  }}
                >
                  Soru bulucunun önerisini yükle
                </button>
              ) : null}
              <button className="btn-secondary mt-2 w-full" disabled={!pageReady || !!drag} onClick={detect}>Bu sayfada yeniden bul</button>
              <p className="mt-1.5 text-xs text-lead">Elle çizilen ve numara verilen kutular korunur.</p>
            </div>
          )}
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
                <select className="input" disabled={busy} value={readingOrder} onChange={(e) => changeReadingOrder(e.currentTarget.value as CropReadingOrder)}>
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
            <ul className="flex max-h-[58vh] flex-col gap-1 overflow-y-auto pr-0.5">
              {pageBoxes.map((b, i) => {
                const isSel = b.id === selected;
                const effDiff = b.difficulty ?? defaults.difficulty;
                const isCustomDiff = b.difficulty !== undefined;
                const hasCustomTopic = !!b.topic.trim();
                const isDropTarget = dropRowIdx === i && dragRowIdx !== null && dragRowIdx !== i;
                return (
                  <li
                    key={b.id}
                    draggable={!busy}
                    onDragStart={(e) => {
                      if (dragHandleIdRef.current !== b.id) {
                        e.preventDefault();
                        return;
                      }
                      setDragRowIdx(i);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragOver={(e) => {
                      if (dragRowIdx === null) return;
                      e.preventDefault();
                      setDropRowIdx(i);
                    }}
                    onDrop={(e) => {
                      if (dragRowIdx === null) return;
                      e.preventDefault();
                      moveRow(dragRowIdx, i);
                      setDragRowIdx(null);
                      setDropRowIdx(null);
                      dragHandleIdRef.current = null;
                    }}
                    onDragEnd={() => {
                      setDragRowIdx(null);
                      setDropRowIdx(null);
                      dragHandleIdRef.current = null;
                    }}
                    className={`rounded-md border px-1.5 py-1.5 transition-colors ${
                      isSel ? "border-ink/40 bg-ink-soft" : "border-transparent hover:bg-paper"
                    } ${dragRowIdx === i ? "opacity-45" : ""} ${isDropTarget ? "border-t-2 border-t-brand-600" : ""}`}
                    onClick={() => setSelected(b.id)}
                  >
                    {/* 1. satır: tutamaç + no + A–E + K/O/Z hapı + sil */}
                    <div className="flex items-center gap-1.5">
                      <span
                        role="button"
                        tabIndex={-1}
                        aria-label="Sürükleyerek sırayı değiştir"
                        title="Sürükleyerek sırayı değiştir"
                        onPointerDown={() => {
                          dragHandleIdRef.current = b.id;
                        }}
                        onPointerUp={() => {
                          dragHandleIdRef.current = null;
                        }}
                        className="cursor-grab px-0.5 text-xs leading-none text-lead/70 select-none hover:text-graphite active:cursor-grabbing"
                      >
                        ⋮⋮
                      </span>
                      <input
                        className="input num w-12 shrink-0 px-1 py-0.5 text-center text-xs font-semibold"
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
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelected(b.id);
                              setPageBoxes((l) => l.map((x) => (x.id === b.id ? { ...x, answer: x.answer === a ? "" : a } : x)));
                            }}
                            className={`size-6 rounded-full border text-[11px] font-semibold ${b.answer === a ? "border-graphite bg-graphite text-surface" : "border-ink/40 text-lead hover:border-graphite"}`}
                          >
                            {a}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        title={`Zorluk: ${DIFFICULTY[effDiff]}${isCustomDiff ? "" : " (varsayılan)"} · Değiştirmek için tıklayın`}
                        aria-label={`${i + 1}. soru zorluğu: ${DIFFICULTY[effDiff]}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected(b.id);
                          setPageBoxes((l) => l.map((x) => (x.id === b.id ? { ...x, difficulty: nextDiff(effDiff) } : x)));
                        }}
                        className={`ml-auto flex h-6 min-w-6 shrink-0 items-center justify-center rounded border px-1 text-[11px] font-bold ${diffPillClass(effDiff, isCustomDiff)}`}
                      >
                        {diffShort(effDiff)}
                      </button>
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
                    </div>

                    {b.notes && b.notes.length > 0 && (
                      <p className={`mt-1 pl-4 text-[11px] ${b.review ? "text-red-700" : "text-lead"}`}>
                        {b.review ? "İnceleyin: " : ""}
                        {b.notes.join(" · ")}
                      </p>
                    )}

                    {/* 2. satır: aktif satırda geniş Konu + Aşağıya uygula + 3'lü zorluk + konu çipleri */}
                    {isSel ? (
                      <div className="mt-2 space-y-1.5 pl-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-1">
                          <SelectOrNew
                            className="input min-w-0 flex-1 px-2 py-1 text-xs"
                            options={topicOptions}
                            empty={defaults.topic ? `Varsayılan: ${defaults.topic}` : "Konu seçin"}
                            newLabel="Listede olmayan konu yaz"
                            placeholder={defaults.topic ? `Varsayılan: ${defaults.topic}` : "Konuyu yazın"}
                            value={b.topic}
                            disabled={busy}
                            onChange={(topic) => setPageBoxes((l) => l.map((x) => (x.id === b.id ? { ...x, topic } : x)))}
                            aria-label={`${i + 1}. soru konusu`}
                          />
                          <button
                            type="button"
                            disabled={busy || !hasCustomTopic || i === pageBoxes.length - 1}
                            title="Bu konuyu sonraki boş sorulara uygula"
                            aria-label="Bu konuyu sonraki boş sorulara uygula"
                            onClick={() => setPageBoxes((l) => applyTopicDown(l, i))}
                            className="btn-secondary shrink-0 px-2 py-1 text-xs"
                          >
                            ↓
                          </button>
                        </div>

                        <div className="flex items-center gap-1" role="group" aria-label="Zorluk seçimi">
                          {([1, 2, 3] as const).map((d) => {
                            const active = effDiff === d;
                            return (
                              <button
                                key={d}
                                type="button"
                                disabled={busy}
                                aria-pressed={active}
                                onClick={() => setPageBoxes((l) => l.map((x) => (x.id === b.id ? { ...x, difficulty: d } : x)))}
                                className={`flex-1 rounded border py-0.5 text-[11px] font-medium transition-colors ${
                                  active
                                    ? d === 1
                                      ? "border-emerald-600 bg-emerald-600 text-white"
                                      : d === 3
                                        ? "border-orange-600 bg-orange-600 text-white"
                                        : "border-graphite bg-graphite text-surface"
                                    : "border-rule text-lead hover:text-graphite"
                                }`}
                              >
                                {DIFFICULTY[d]}
                              </button>
                            );
                          })}
                        </div>

                        {quickTopics.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {quickTopics.map((qt) => (
                              <button
                                key={qt}
                                type="button"
                                disabled={busy}
                                onClick={() => setPageBoxes((l) => l.map((x) => (x.id === b.id ? { ...x, topic: x.topic.trim() === qt ? "" : qt } : x)))}
                                className={`max-w-full truncate rounded-full border px-2 py-0.5 text-[10px] ${
                                  b.topic.trim() === qt
                                    ? "border-brand-600 bg-brand-50 font-semibold text-brand-700"
                                    : "border-rule bg-surface text-lead hover:text-graphite"
                                }`}
                              >
                                {qt}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : hasCustomTopic ? (
                      <p className="mt-0.5 truncate pl-5 text-[11px] text-lead" title={b.topic}>
                        └ {b.topic}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          <button className="btn-primary mt-3 w-full" disabled={!pageReady || !!drag || !pageBoxes.length || invalidNumbers} onClick={() => save()}>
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
    </div>
  );
}
