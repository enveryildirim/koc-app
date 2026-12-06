"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";

/** Kaynağı (yüklenen dosyayı) siler; kesilmiş sorular havuzda kalır. Silme ve liste yenilenirken düğme kilitlidir. */
export default function DeleteSource({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const working = busy || refreshing;
  return (
    <button
      className="link-danger"
      disabled={working}
      onClick={async () => {
        if (!confirm(`"${name}" kaynağı silinsin mi? Kesilmiş sorular havuzda kalır.`)) return;
        setBusy(true);
        const r = await send(`/api/org/question-bank/sources/${id}`, "DELETE");
        setBusy(false);
        if (!r.ok) alert(r.error);
        startTransition(() => router.refresh());
      }}
    >
      {working ? "Siliniyor…" : "Sil"}
    </button>
  );
}
