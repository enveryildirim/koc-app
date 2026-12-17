"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { LIMITS } from "../index";

type QueuedFile = { id: string; file: File; previewUrl: string | null };

let fileSeq = 0;
const nextFileId = () => `qf-${++fileSeq}`;
const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
const fmtMB = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;

/**
 * Kaynak yükleme: tek PDF ya da bir veya daha çok resim.
 * Resimler sürükle-bırakla veya arka arkaya seçilerek listeye eklenir (öncekinin üzerine yazmaz),
 * önizlenir, sırası değiştirilebilir ve tek tek çıkarılabilir.
 */
export default function SourceUpload() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [items, setItems] = useState<QueuedFile[]>([]);
  const [draggingOver, setDraggingOver] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // Unmount'ta blob URL'lerini temizle
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(
    () => () => {
      itemsRef.current.forEach((it) => {
        if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      });
    },
    [],
  );

  function addFiles(incoming: FileList | File[]) {
    const list = [...incoming];
    if (!list.length) return;
    setErr("");

    const hasPdf = list.some(isPdf);
    if (hasPdf) {
      if (list.length > 1) {
        setErr("PDF tek başına yüklenir; resimlerle karıştırılamaz.");
        return;
      }
      setItems((prev) => {
        prev.forEach((it) => it.previewUrl && URL.revokeObjectURL(it.previewUrl));
        return [{ id: nextFileId(), file: list[0], previewUrl: null }];
      });
      return;
    }

    const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name, "tr", { numeric: true }));
    const base = items.some((it) => isPdf(it.file)) ? [] : items;
    if (base.length + sorted.length > LIMITS.maxImages) {
      setErr(`Bir kaynağa en fazla ${LIMITS.maxImages} resim eklenebilir (şu an ${base.length} resim seçili).`);
    }
    const room = Math.max(0, LIMITS.maxImages - base.length);
    const added = sorted.slice(0, room).map((file) => ({
      id: nextFileId(),
      file,
      previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
    }));
    setItems([...base, ...added]);
  }

  function removeAt(index: number) {
    setItems((prev) => {
      const target = prev[index];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  }

  function clearAll() {
    setItems((prev) => {
      prev.forEach((it) => it.previewUrl && URL.revokeObjectURL(it.previewUrl));
      return [];
    });
  }

  function moveItem(from: number, to: number) {
    if (from === to || from < 0 || to < 0) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }

  function sortByName() {
    setItems((prev) => [...prev].sort((a, b) => a.file.name.localeCompare(b.file.name, "tr", { numeric: true })));
  }

  const totalBytes = items.reduce((n, it) => n + it.file.size, 0);
  const singlePdf = items.length === 1 && isPdf(items[0].file);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!items.length) return setErr("Dosya seçin veya sürükleyip bırakın.");
    if (totalBytes > LIMITS.requestMB * 1024 * 1024) {
      return setErr(`Seçilen dosyalar toplam ${LIMITS.requestMB} MB'ı geçiyor; birkaç kaynak hâlinde yükleyin.`);
    }
    if (items.length > LIMITS.maxImages) {
      return setErr(`Bir kaynağa en fazla ${LIMITS.maxImages} resim eklenebilir.`);
    }
    setBusy(true);
    setErr("");
    const form = new FormData();
    form.set("name", name);
    items.forEach((it) => form.append("files", it.file));
    const r = await send<{ id: string }>("/api/org/question-bank/sources", "POST", form);
    if (!r.ok) {
      setBusy(false);
      return setErr(r.error);
    }
    router.push(`/kurum/soru-havuzu/kes/${r.data.id}`);
  }

  return (
    <form onSubmit={submit} className="card mb-4 space-y-3 px-4 py-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-60 flex-1">
          <span className="label">Kaynak adı</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ör. TYT Matematik Fasikül 3 (boşsa dosya adı)"
          />
        </label>
        <button className="btn-primary" disabled={busy || !items.length}>
          {busy ? "Yükleniyor…" : items.length > 1 ? `Yükle (${items.length} resim) ve kes` : "Yükle ve kesmeye başla"}
        </button>
      </div>

      {/* Sürükle-bırak + eklemeli dosya seçici */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => !busy && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !busy) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDraggingOver(true);
        }}
        onDragLeave={() => setDraggingOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDraggingOver(false);
          if (!busy && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-5 text-center transition-colors ${
          draggingOver ? "border-brand-600 bg-brand-50/50" : "border-rule bg-paper/60 hover:border-graphite/50"
        }`}
      >
        <p className="text-sm font-medium text-graphite">
          {items.length && !singlePdf
            ? "Daha fazla resim eklemek için tıklayın veya sürükleyip bırakın"
            : "PDF ya da sayfa fotoğraflarını buraya bırakın veya tıklayın"}
        </p>
        <p className="mt-1 text-xs text-lead">
          Birden çok resmi tek seferde seçebilir ya da arka arkaya ekleyebilirsiniz (en fazla {LIMITS.maxImages} resim, her biri {LIMITS.imageMB} MB; tek PDF en fazla {LIMITS.sourceMB} MB).
        </p>
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept="application/pdf,image/png,image/jpeg,image/webp"
          multiple
          onChange={(e) => {
            if (e.target.files?.length) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {/* Seçilen dosyalar */}
      {items.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-lead">
            <span>
              <b>{singlePdf ? "1 PDF" : `${items.length} resim`}</b> · {fmtMB(totalBytes)}
              {items.length > 1 && " · Sürükleyerek sırayı değiştirebilirsiniz"}
            </span>
            <div className="flex items-center gap-3">
              {items.length > 1 && (
                <button type="button" onClick={sortByName} className="hover:text-graphite hover:underline">
                  Adına göre sırala
                </button>
              )}
              <button type="button" onClick={clearAll} className="hover:text-red-700 hover:underline">
                Temizle
              </button>
            </div>
          </div>

          {singlePdf ? (
            <div className="flex items-center justify-between rounded-md border border-rule bg-paper px-3 py-2 text-xs">
              <span className="truncate font-medium">{items[0].file.name}</span>
              <button type="button" onClick={() => removeAt(0)} className="ml-2 text-lead hover:text-red-700" aria-label="PDF'i kaldır">
                ✕
              </button>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
              {items.map((it, idx) => (
                <li
                  key={it.id}
                  draggable={!busy}
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIdx !== null) moveItem(dragIdx, idx);
                    setDragIdx(null);
                  }}
                  onDragEnd={() => setDragIdx(null)}
                  className={`group relative cursor-grab overflow-hidden rounded-md border bg-paper text-center active:cursor-grabbing ${
                    dragIdx === idx ? "border-brand-600 opacity-50" : "border-rule"
                  }`}
                >
                  <span className="num absolute top-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeAt(idx);
                    }}
                    className="absolute top-1 right-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-white opacity-90 hover:bg-red-700"
                    aria-label={`${it.file.name} resmini çıkar`}
                  >
                    ✕
                  </button>
                  {it.previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- yerel önizleme blob URL'i
                    <img src={it.previewUrl} alt={it.file.name} className="h-24 w-full object-cover" />
                  ) : (
                    <div className="flex h-24 items-center justify-center text-xs text-lead">Resim</div>
                  )}
                  <p className="truncate px-1 py-1 text-[10px] text-lead" title={it.file.name}>
                    {it.file.name}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {err && <p className="text-sm text-red-700">{err}</p>}
    </form>
  );
}
