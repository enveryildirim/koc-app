"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send as request, type Method } from "@/shared/ui/request";
import { COURSE_KINDS, COURSE_KIND_KEYS } from "@/modules/schedule";
import { maxTotalOf, type Criterion } from "../index";

type Rubric = { id: string; name: string; kind: string; criteria: Criterion[] };
type Draft = { name: string; kind: string; criteria: { name: string; max: string }[] };

const toDraft = (r?: { name: string; kind: string; criteria: Criterion[] }): Draft =>
  r ? { name: r.name, kind: r.kind, criteria: r.criteria.map((c) => ({ name: c.name, max: String(c.max) })) } : { name: "", kind: "", criteria: [{ name: "", max: "" }] };

/** Puan cetvelleri (yönetici): liste, ekleme ve düzenleme. */
export default function RubricManager({ rubrics }: { rubrics: Rubric[] }) {
  const router = useRouter();
  const [edit, setEdit] = useState<{ id: string | null; d: Draft } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(url: string, method: Method, body?: unknown) {
    setBusy(true);
    setError("");
    const r = await request(url, method, body);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return false;
    }
    router.refresh();
    return true;
  }

  async function saveDraft() {
    if (!edit) return;
    const body = { name: edit.d.name, kind: edit.d.kind, criteria: edit.d.criteria.map((c) => ({ name: c.name, max: Number(c.max) })) };
    const ok = edit.id ? await send(`/api/org/rubrics/${edit.id}`, "PUT", body) : await send("/api/org/rubrics", "POST", body);
    if (ok) setEdit(null);
  }

  const setD = (d: Draft) => setEdit((e) => (e ? { ...e, d } : e));

  const form = edit && (
    <div className="space-y-3 bg-paper/60 p-3.5">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div>
          <label className="label">Cetvel adı</label>
          <input className="input" value={edit.d.name} onChange={(e) => setD({ ...edit.d, name: e.target.value })} placeholder="ör. Kur'an okuma" />
        </div>
        <div>
          <label className="label">Önerildiği ders türü</label>
          <select className="input" value={edit.d.kind} onChange={(e) => setD({ ...edit.d, kind: e.target.value })}>
            <option value="">Hepsi</option>
            {COURSE_KIND_KEYS.map((k) => (
              <option key={k} value={k}>{COURSE_KINDS[k].label}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <span className="label">Kriterler ve en yüksek puan</span>
        <div className="space-y-1.5">
          {edit.d.criteria.map((c, i) => (
            <div key={i} className="flex gap-2">
              <input className="input" value={c.name} placeholder="Kriter" onChange={(e) => setD({ ...edit.d, criteria: edit.d.criteria.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
              <input className="input num w-20" inputMode="numeric" value={c.max} placeholder="Puan" onChange={(e) => setD({ ...edit.d, criteria: edit.d.criteria.map((x, j) => (j === i ? { ...x, max: e.target.value.replace(/\D/g, "") } : x)) })} />
              <button className="px-1 text-lead hover:text-red-700" aria-label="Kriteri sil" disabled={edit.d.criteria.length === 1} onClick={() => setD({ ...edit.d, criteria: edit.d.criteria.filter((_, j) => j !== i) })}>×</button>
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex items-center justify-between text-sm">
          {edit.d.criteria.length < 8 ? (
            <button className="font-medium text-brand-600" onClick={() => setD({ ...edit.d, criteria: [...edit.d.criteria, { name: "", max: "" }] })}>+ Kriter</button>
          ) : <span />}
          <span className="text-lead">Toplam <span className="num font-semibold text-graphite">{edit.d.criteria.reduce((s, c) => s + (Number(c.max) || 0), 0)}</span> puan</span>
        </div>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button className="btn-primary" disabled={busy} onClick={saveDraft}>Kaydet</button>
        <button className="btn text-lead" onClick={() => { setEdit(null); setError(""); }}>Vazgeç</button>
        {edit.id && (
          <button
            className="link-danger ml-auto"
            disabled={busy}
            onClick={() => confirm("Cetvel silinsin mi? Daha önce açılmış değerlendirmeler etkilenmez.") && send(`/api/org/rubrics/${edit.id}`, "DELETE").then((ok) => ok && setEdit(null))}
          >
            Sil
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="max-w-3xl">
      <section className="card">
        <div className="flex items-center justify-between border-b border-rule/70 px-3.5 py-2.5">
          <h2 className="card-title">Puan cetvelleri <span className="font-normal text-lead">({rubrics.length})</span></h2>
          {!edit && <button className="text-sm font-medium text-brand-600" onClick={() => setEdit({ id: null, d: toDraft() })}>+ Yeni cetvel</button>}
        </div>
        {edit && !edit.id && form}
        <ul className="divide-y divide-rule/70">
          {rubrics.map((r) =>
            edit?.id === r.id ? (
              <li key={r.id}>{form}</li>
            ) : (
              <li key={r.id}>
                <button className="w-full px-3.5 py-2.5 text-left hover:bg-paper" onClick={() => setEdit({ id: r.id, d: toDraft(r) })}>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium">{r.name}</span>
                    {r.kind && <span className={`badge ${COURSE_KINDS[r.kind]?.cls ?? ""}`}>{COURSE_KINDS[r.kind]?.label}</span>}
                    <span className="num ml-auto text-[13px] text-lead">{maxTotalOf(r.criteria)} puan</span>
                  </span>
                  <span className="block text-[13px] text-lead">{r.criteria.map((c) => `${c.name} ${c.max}`).join(" · ")}</span>
                </button>
              </li>
            ),
          )}
          {rubrics.length === 0 && !edit && <li className="px-3.5 py-4 text-sm text-lead">Henüz puan cetveli yok.</li>}
        </ul>
      </section>
    </div>
  );
}
