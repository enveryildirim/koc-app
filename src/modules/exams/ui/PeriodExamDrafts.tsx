"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";

export type DraftRow = { id: string; revision: number; name: string; period: string; courses: number; questions: number; students: number; updated: string };

/** Denemeler listesinin üstündeki "Taslaklar": hazırlığa dönüş ve onaylı silme. Kitapçığı oluşmamış taslak silinebilir. */
export default function PeriodExamDrafts({ drafts }: { drafts: DraftRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  if (!drafts.length) return null;

  async function remove(draft: DraftRow) {
    if (!confirm(`“${draft.name}” taslağı silinsin mi?\n${draft.period} · ${draft.questions} seçili soru · Son kayıt ${draft.updated}`)) return;
    setBusy(draft.id);
    setError("");
    const result = await send("/api/org/exams/personalized/drafts", "DELETE", { id: draft.id, revision: draft.revision });
    setBusy("");
    if (!result.ok) return setError(result.error);
    router.refresh();
  }

  return (
    <section className="card" aria-labelledby="period-drafts">
      <h2 id="period-drafts" className="card-title border-b border-rule px-4 py-3">Taslaklar · {drafts.length}</h2>
      <ul className="divide-y divide-rule/70">
        {drafts.map((draft) => <li key={draft.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
          <div className="min-w-0">
            <Link href={`/kurum/denemeler/kisisel?draft=${encodeURIComponent(draft.id)}`} className="font-medium hover:text-brand-600">{draft.name}</Link>
            <span className="block text-[12.5px] text-lead">{draft.period} · {draft.students} öğrenci · {draft.courses} ders · {draft.questions} soru · Son kayıt {draft.updated}</span>
          </div>
          <div className="flex shrink-0 gap-2">
            <Link href={`/kurum/denemeler/kisisel?draft=${encodeURIComponent(draft.id)}`} className="btn-secondary">Hazırlamaya devam et</Link>
            <button type="button" className="link-danger" disabled={busy === draft.id} onClick={() => void remove(draft)}>{busy === draft.id ? "Siliniyor…" : "Taslağı sil"}</button>
          </div>
        </li>)}
      </ul>
      {error && <p role="alert" className="px-4 pb-3 text-sm text-red-700">{error}</p>}
    </section>
  );
}
