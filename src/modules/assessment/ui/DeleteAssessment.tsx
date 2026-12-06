"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startNavProgress } from "@/shared/ui/NavProgress";

/** Değerlendirmeyi ve puanlarını siler, sonra `backHref`'e döner. Silme sürerken düğme kilitlidir. */
export default function DeleteAssessment({ id, backHref }: { id: string; backHref: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [leaving, startTransition] = useTransition();
  return (
    <button
      className="text-sm text-lead/70 hover:text-red-600 disabled:opacity-60"
      disabled={busy || leaving}
      onClick={async () => {
        if (!confirm("Değerlendirme ve girilmiş bütün puanları silinsin mi?")) return;
        setBusy(true);
        const res = await fetch(`/api/kurum/degerlendirme/${id}`, { method: "DELETE" }).catch(() => null);
        setBusy(false);
        if (!res?.ok) return alert((await res?.json().catch(() => ({})))?.error ?? "Silinemedi.");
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
}
