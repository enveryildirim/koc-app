"use client";

import { useEffect, useRef, useState } from "react";
import type { HelpVideo as Video } from "@/shared/help";

/** Video ve kapak görselinin adresi (public/videolar/, video/ projesinde üretilir). */
const src = (id: string, ext: "mp4" | "jpg") => `/videolar/${id}.${ext}`;

/**
 * Yardım panelindeki "nasıl yapılır" videosu. Panelde kapak ve süre görünür; video büyük pencerede oynar
 * (dar panelde videodaki yazılar okunmaz). Esc yalnızca videoyu kapatır, yardım paneli açık kalır.
 */
export default function HelpVideo({ video }: { video: Video }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative block w-full overflow-hidden rounded-lg ring-1 ring-rule hover:ring-graphite/40"
        aria-label={`Videoyu izle: ${video.title} (${video.seconds} saniye)`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- sabit kapak görseli; boyutlandırma gerekmez */}
        <img src={src(video.id, "jpg")} alt="" width={640} height={360} loading="lazy" className="aspect-video w-full bg-paper object-cover" />
        <span className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/70 to-transparent px-3 pt-6 pb-2 text-left text-[13px] font-medium text-white">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-white text-graphite group-hover:scale-105">
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.8v8.4L10 6z" fill="currentColor" /></svg>
          </span>
          Videoyu izle · {video.seconds} sn
        </span>
      </button>
      {open && <Player video={video} onClose={() => setOpen(false)} />}
    </>
  );
}

function Player({ video, onClose }: { video: Video; onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const trigger = document.activeElement;
    // Yakalama aşamasında: Esc yardım panelini (window dinleyicisi) kapatmasın
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close.current();
    };
    window.addEventListener("keydown", onKey, true);
    closeButton.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-3 sm:p-8" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={video.title} className="w-full max-w-[1100px]" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between gap-3 text-white">
          <h2 className="text-base font-semibold">{video.title}</h2>
          <button ref={closeButton} type="button" onClick={onClose} className="rounded px-2 py-1 text-sm text-white/85 hover:bg-white/10 hover:text-white">
            Kapat
          </button>
        </div>
        <video
          src={src(video.id, "mp4")}
          poster={src(video.id, "jpg")}
          controls
          autoPlay
          playsInline
          className="aspect-video w-full rounded-lg bg-black"
        />
      </div>
    </div>
  );
}
