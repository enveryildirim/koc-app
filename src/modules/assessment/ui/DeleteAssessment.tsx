"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startNavProgress } from "@/shared/ui/NavProgress";
import { send } from "@/shared/ui/request";

/** Değerlendirmeyi ve puanlarını siler, sonra `backHref`'e döner. Silme sürerken düğme kilitlidir. */
export default function DeleteAssessment({ id, backHref }: { id: string; backHref: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [leaving, startTransition] = useTransition();
  return (
    <button
      className="link-danger"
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
}
