"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startNavProgress } from "@/shared/ui/NavProgress";
import { send } from "@/shared/ui/request";
import { menuItemDanger } from "@/shared/ui/ActionMenu";

/**
 * Değerlendirmeyi ve puanlarını siler, sonra `backHref`'e döner. Silme sürerken düğme kilitlidir.
 * `asMenuItem`: sayfa başlığındaki ⋯ menüsünün (ActionMenu) satırı olarak çizilir; silme sürerken menü açık kalır.
 */
export default function DeleteAssessment({ id, backHref, asMenuItem = false }: { id: string; backHref: string; asMenuItem?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [leaving, startTransition] = useTransition();

  return (
    <button
      type="button"
      data-stay
      className={asMenuItem ? menuItemDanger : "link-danger"}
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
