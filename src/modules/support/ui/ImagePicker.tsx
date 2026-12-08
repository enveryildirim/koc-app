"use client";

import { useEffect, useMemo, useRef } from "react";
import { SUPPORT_LIMITS } from "../index";

const TYPES = ["image/png", "image/jpeg", "image/webp"];

/**
 * Ekran görüntüleri: dosya seçme ve panodan yapıştırma (Ctrl+V / ⌘V; yapıştırma formun her yerinde çalışır, `onPaste` ile).
 * Görseller küçük önizlemeyle listelenir, tek tek çıkarılabilir. Tür ve boyut sunucuda da denetlenir.
 */
export function useImagePaste(add: (files: File[]) => void) {
  return (e: React.ClipboardEvent) => {
    const files = [...e.clipboardData.files].filter((f) => TYPES.includes(f.type));
    if (!files.length) return;
    e.preventDefault();
    add(files.map((f, i) => (f.name && f.name !== "image.png" ? f : new File([f], `ekran-goruntusu-${Date.now()}-${i + 1}.png`, { type: f.type }))));
  };
}

/** Eklenecek görselleri sınırlara göre süzer; uyarı metnini döndürür (sorun yoksa ""). */
export function acceptImages(current: File[], incoming: File[]): { files: File[]; warning: string } {
  const ok = incoming.filter((f) => TYPES.includes(f.type) && f.size <= SUPPORT_LIMITS.imageMB * 1024 * 1024);
  const room = SUPPORT_LIMITS.images - current.length;
  const files = [...current, ...ok.slice(0, Math.max(0, room))];
  const warning = ok.length < incoming.length
    ? `Yalnızca PNG, JPG ya da WEBP ve en fazla ${SUPPORT_LIMITS.imageMB} MB görsel eklenebilir.`
    : ok.length > room ? `Bir mesaja en fazla ${SUPPORT_LIMITS.images} görsel eklenebilir.` : "";
  return { files, warning };
}

export default function ImagePicker({ files, onChange, onWarning, disabled }: {
  files: File[]; onChange: (files: File[]) => void; onWarning: (message: string) => void; disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary" disabled={disabled || files.length >= SUPPORT_LIMITS.images} onClick={() => input.current?.click()}>
          Ekran görüntüsü ekle
        </button>
        <span className="text-xs text-lead">ya da kopyaladığınız görüntüyü buraya yapıştırın (Ctrl+V). En fazla {SUPPORT_LIMITS.images} görsel.</span>
        <input ref={input} type="file" accept={TYPES.join(",")} multiple hidden onChange={(e) => {
          const { files: next, warning } = acceptImages(files, [...(e.target.files ?? [])]);
          onChange(next);
          onWarning(warning);
          e.target.value = "";
        }} />
      </div>
      {files.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {files.map((f, i) => (
            <li key={urls[i]} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- yerel önizleme (blob:) */}
              <img src={urls[i]} alt={f.name} className="h-20 w-28 rounded-md object-cover ring-1 ring-rule" />
              <button type="button" disabled={disabled} aria-label={`${f.name} görselini çıkar`}
                className="absolute -top-2 -right-2 inline-flex size-6 items-center justify-center rounded-full bg-graphite text-xs text-surface"
                onClick={() => onChange(files.filter((_, j) => j !== i))}>×</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
