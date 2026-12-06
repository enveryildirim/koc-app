"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";

/** Öğrencinin deneme sonucunu siler. Silme ve liste yenilenirken düğme kilitlidir. */
export default function DeleteResult({ url }: { url: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const working = busy || refreshing;
  return (
    <button
      className="link-danger disabled:cursor-wait"
      title={working ? "Siliniyor…" : "Sonucu sil"}
      aria-label={working ? "Siliniyor" : "Sonucu sil"}
      disabled={working}
      onClick={async () => {
        if (!confirm("Bu öğrencinin sonucu silinsin mi?")) return;
        setBusy(true);
        const r = await send(url, "DELETE");
        setBusy(false);
        if (!r.ok) return alert(r.error);
        startTransition(() => router.refresh());
      }}
    >
      {working ? "…" : "✕"}
    </button>
  );
}
