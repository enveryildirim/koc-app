"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startNavProgress } from "@/shared/ui/NavProgress";
import { send } from "@/shared/ui/request";

/** Değerlendirmeyi ve puanlarını siler, sonra `backHref`'e döner. Silme sürerken düğme kilitlidir. */
export default function DeleteAssessment({ id, backHref, inMenu = false }: { id: string; backHref: string; inMenu?: boolean }) {
  const router = useRouter();
  const menu = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState(false);
  const [leaving, startTransition] = useTransition();

  useEffect(() => {
    if (!inMenu) return;
    const dismissOutside = (event: PointerEvent) => {
      const details = menu.current;
      if (details?.open && event.target instanceof Node && !details.contains(event.target)) details.open = false;
    };
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [inMenu]);

  const button = (
    <button
      type="button"
      className={inMenu ? "block w-full rounded px-3 py-2 text-left text-sm font-medium whitespace-nowrap text-red-700 hover:bg-red-50 disabled:opacity-50" : "link-danger"}
      disabled={busy || leaving}
      onClick={async () => {
        if (!confirm("Değerlendirme ve girilmiş bütün puanları silinsin mi?")) return;
        setBusy(true);
        const r = await send(`/api/org/assessments/${id}`, "DELETE");
        setBusy(false);
        if (!r.ok) return alert(r.error);
        startNavProgress();
        startTransition(() => {
          router.push(backHref);
          router.refresh();
        });
      }}
    >
      {busy || leaving ? "Siliniyor…" : "Değerlendirmeyi sil"}
    </button>
  );

  if (!inMenu) return button;

  return (
    <details ref={menu} className="relative" onKeyDown={(event) => {
      if (event.key !== "Escape" || !event.currentTarget.open) return;
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }}>
      <summary aria-label="Diğer işlemler" title="Diğer işlemler" className="btn-secondary cursor-pointer list-none px-2.5 [&::-webkit-details-marker]:hidden">…</summary>
      <div className="absolute right-0 top-full z-30 mt-1 rounded-md border border-rule bg-surface p-1 shadow-lg">
        {button}
      </div>
    </details>
  );
}
