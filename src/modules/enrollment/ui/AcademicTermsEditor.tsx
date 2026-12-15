"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addDays, fmtDay } from "@/shared/date";
import { send } from "@/shared/ui/request";
import { suggestTerms } from "../academicYear";

type Term = { id?: string; name: string; startsOn: string; endsOn: string };

/**
 * Eğitim yılının dönemleri (dahili derste devreler). Yönetici satırları düzenler ve kaydeder; dönem yoksa türün
 * önerdiği adlarla yıl eşit bölünerek doldurulabilir. `label`: "Dönem" ya da "Devre".
 */
export default function AcademicTermsEditor({ yearId, startsOn, endsOn, initial, suggested, label, editable }: {
  yearId: string; startsOn: string; endsOn: string; initial: Term[]; suggested: string[]; label: string; editable: boolean;
}) {
  const router = useRouter();
  const [terms, setTerms] = useState<Term[]>(initial);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const plural = label === "Devre" ? "Devreler" : "Dönemler";

  async function save() {
    setBusy(true);
    setError("");
    const r = await send<{ terms: Term[] }>(`/api/org/academic-years/${yearId}/terms`, "PUT", { terms });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setTerms(r.data.terms);
    setEditing(false);
    router.refresh();
  }
  const set = (i: number, patch: Partial<Term>) => setTerms((list) => list.map((t, j) => (j === i ? { ...t, ...patch } : t)));

  if (!editing) {
    return (
      <section className="card space-y-2 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{plural}</h3>
          {editable && (
            <div className="flex gap-2">
              {!terms.length && suggested.length > 0 && (
                <button className="btn-secondary" onClick={() => { setTerms(suggestTerms(suggested, startsOn, endsOn)); setEditing(true); }}>
                  Önerilenleri doldur ({suggested.join(", ")})
                </button>
              )}
              <button className="btn-secondary" onClick={() => setEditing(true)}>{terms.length ? "Düzenle" : `${label} ekle`}</button>
            </div>
          )}
        </div>
        {terms.length ? (
          <ul className="divide-y divide-rule text-sm">
            {terms.map((t) => (
              <li key={t.id ?? t.name} className="flex flex-wrap justify-between gap-2 py-1.5">
                <span className="font-medium">{t.name}</span>
                <span className="text-lead">{fmtDay(t.startsOn)} – {fmtDay(t.endsOn)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-lead">{plural} tanımlanmadı. Raporlar ve karneler {label.toLocaleLowerCase("tr")} seçimini buradan alır.</p>}
      </section>
    );
  }

  return (
    <section className="card space-y-3 px-4 py-4 sm:px-5">
      <h3 className="font-semibold">{plural}</h3>
      <fieldset disabled={busy} className="space-y-2">
        {terms.map((t, i) => (
          <div key={t.id ?? `new-${i}`} className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-sm">Ad
              <input className="input w-40" required value={t.name} onChange={(e) => set(i, { name: e.target.value })} />
            </label>
            <label className="grid gap-1 text-sm">Başlangıç
              <input className="input" type="date" min={startsOn} max={endsOn} required value={t.startsOn} onChange={(e) => set(i, { startsOn: e.target.value })} />
            </label>
            <label className="grid gap-1 text-sm">Bitiş
              <input className="input" type="date" min={startsOn} max={endsOn} required value={t.endsOn} onChange={(e) => set(i, { endsOn: e.target.value })} />
            </label>
            <button type="button" className="btn-secondary" aria-label={`${t.name || label} satırını kaldır`}
              onClick={() => setTerms((list) => list.filter((_, j) => j !== i))}>Kaldır</button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {terms.length < 6 && (
            <button type="button" className="btn-secondary" onClick={() => {
              const last = terms[terms.length - 1]?.endsOn;
              const start = last && last < endsOn ? addDays(last, 1) : startsOn;
              setTerms((list) => [...list, { name: `${list.length + 1}. ${label.toLocaleLowerCase("tr")}`, startsOn: start, endsOn }]);
            }}>+ {label}</button>
          )}
          <button type="button" className="btn-primary" onClick={() => void save()}>Kaydet</button>
          <button type="button" className="btn-secondary" onClick={() => { setTerms(initial); setEditing(false); setError(""); }}>Vazgeç</button>
        </div>
        {terms.length > 0 && <p className="text-xs text-lead">Silinen bir {label.toLocaleLowerCase("tr")} kaydedince kalkar; {plural.toLocaleLowerCase("tr")} çakışamaz ve yılın içinde kalmalıdır.</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </fieldset>
    </section>
  );
}
