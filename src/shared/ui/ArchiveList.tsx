"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export type ArchivedItem = { id: string; name: string; detail?: string; archivedAt: string };

/**
 * Listenin altındaki "Arşiv (n)" bölümü: geçmişi olduğu için silinmeyip arşivlenen kayıtlar ve "Geri al".
 * `restoreBase`: kaydın API yolu; geri alma `${restoreBase}/${id}/restore` adresine POST edilir.
 */
export default function ArchiveList({ items, restoreBase, note }: { items: ArchivedItem[]; restoreBase: string; note?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  if (!items.length) return null;

  async function restore(id: string) {
    setBusy(id);
    setError("");
    const res = await fetch(`${restoreBase}/${id}/restore`, { method: "POST" }).catch(() => null);
    setBusy(null);
    if (!res?.ok) return setError((await res?.json().catch(() => null))?.error ?? "Geri alınamadı.");
    router.refresh();
  }

  return (
    <details className="mt-6 text-sm">
      <summary className="cursor-pointer select-none font-medium text-lead hover:text-graphite">Arşiv ({items.length})</summary>
      {note && <p className="mt-2 text-lead">{note}</p>}
      {error && <p className="mt-2 text-red-700">{error}</p>}
      <ul className="mt-2 divide-y divide-rule rounded-lg border border-rule">
        {items.map((it) => (
          <li key={it.id} className="flex items-center gap-3 px-4 py-2">
            <span className="font-medium">{it.name}</span>
            {it.detail && <span className="text-lead">{it.detail}</span>}
            <span className="ml-auto text-[12.5px] text-lead">{new Date(it.archivedAt).toLocaleDateString("tr-TR")} arşivlendi</span>
            <button className="btn-secondary px-2.5 py-1 text-[13px]" disabled={busy === it.id} onClick={() => restore(it.id)}>
              {busy === it.id ? "…" : "Geri al"}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
