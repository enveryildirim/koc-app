"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

/** Öğrencinin deneme sonucunu siler. Silme ve liste yenilenirken düğme kilitlidir. */
export default function DeleteResult({ url }: { url: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const working = busy || refreshing;
  return (
    <button
      className="text-slate-300 hover:text-red-600 disabled:cursor-wait"
      title={working ? "Siliniyor…" : "Sonucu sil"}
      aria-label={working ? "Siliniyor" : "Sonucu sil"}
      disabled={working}
      onClick={async () => {
        if (!confirm("Bu öğrencinin sonucu silinsin mi?")) return;
        setBusy(true);
        const res = await fetch(url, { method: "DELETE" }).catch(() => null);
        setBusy(false);
        if (!res?.ok) return alert((await res?.json().catch(() => ({})))?.error ?? "Silinemedi.");
        startTransition(() => router.refresh());
      }}
    >
      {working ? "…" : "✕"}
    </button>
  );
}
