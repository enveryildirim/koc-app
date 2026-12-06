"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

/** Kaynağı (yüklenen dosyayı) siler; kesilmiş sorular havuzda kalır. Silme ve liste yenilenirken düğme kilitlidir. */
export default function DeleteSource({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const working = busy || refreshing;
  return (
    <button
      className="text-[13px] text-lead hover:text-red-700 disabled:opacity-60"
      disabled={working}
      onClick={async () => {
        if (!confirm(`"${name}" kaynağı silinsin mi? Kesilmiş sorular havuzda kalır.`)) return;
        setBusy(true);
        const res = await fetch(`/api/kurum/soru-havuzu/kaynaklar/${id}`, { method: "DELETE" }).catch(() => null);
        setBusy(false);
        if (!res?.ok) alert((await res?.json().catch(() => ({})))?.error ?? "Silinemedi.");
        startTransition(() => router.refresh());
      }}
    >
      {working ? "Siliniyor…" : "Sil"}
    </button>
  );
}
