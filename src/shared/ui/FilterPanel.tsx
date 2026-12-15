"use client";

import { useId, useState } from "react";

/**
 * Rapor filtreleri. Geniş ekranda içerik olduğu gibi görünür; telefonda tek bir "Filtreler" düğmesinin arkasında
 * toplanır ve düğme etkin seçimleri özetler. İçerik sunucuda üretilir, yalnızca açık/kapalı durumu burada tutulur.
 */
export default function FilterPanel({ summary, children }: { summary: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="no-print">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className="btn-secondary mb-2 flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm sm:hidden">
        <span className="min-w-0">
          <b>Filtreler</b>
          {summary && <span className="block truncate text-xs font-normal text-lead">{summary}</span>}
        </span>
        <span aria-hidden className={`text-lead transition ${open ? "rotate-180" : ""}`}>▾</span>
      </button>
      <div id={id} className={open ? "" : "max-sm:hidden"}>{children}</div>
    </div>
  );
}
