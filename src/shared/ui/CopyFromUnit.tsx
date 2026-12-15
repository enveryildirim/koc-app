"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Drawer from "./Drawer";
import { send } from "./request";

type Person = { id: string; label: string; detail: string; exists: boolean };
type Unit = { id: string; name: string; detail: string };

/**
 * "Başka birimden ekle" paneli (`?copy=1`): aynı kurumun, yöneticisi olunan başka biriminden kişi seçilip bu birime
 * kopyalanır. Kayıtlar arasında bağ kurulmaz. Liste `GET {endpoint}?from=<birim>`'den gelir (`people` ya da `students`),
 * seçim `POST {endpoint}` ile gönderilir. Bu birimde zaten olanlar işaretlenemez.
 */
export default function CopyFromUnit({ open, units, endpoint, noun, classes }: {
  open: boolean;
  units: Unit[];
  endpoint: string;
  /** "öğrenci" ya da "kişi" */
  noun: string;
  /** Öğrenciler için bu birimin sınıfları: eklenenler seçilen sınıfa yerleşir. */
  classes?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [from, setFrom] = useState(units[0]?.id ?? "");
  const [people, setPeople] = useState<Person[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [classroomId, setClassroomId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  /** Bazı kişiler atlandıysa panel sonucu gösterir; "Tamam" eklenenleri listede vurgulayarak kapatır. */
  const [done, setDone] = useState<{ created: number; ids: string[]; skipped: string[] } | null>(null);

  useEffect(() => {
    if (!open || !from) return;
    let live = true;
    setPeople(null);
    setPicked(new Set());
    setError("");
    void send<{ students?: { id: string; studentNo: string; name: string; className: string; exists: boolean }[]; people?: { id: string; name: string; branch: string; role: string; exists: boolean }[] }>(
      `${endpoint}?from=${encodeURIComponent(from)}`, "GET",
    ).then((r) => {
      if (!live) return;
      if (!r.ok) return setError(r.error);
      setPeople(r.data.students?.map((s) => ({ id: s.id, label: s.name, detail: [s.studentNo, s.className].filter(Boolean).join(" · "), exists: s.exists }))
        ?? r.data.people?.map((p) => ({ id: p.id, label: p.name, detail: p.role === "MENTOR" ? "Etüt mesulü" : p.branch, exists: p.exists }))
        ?? []);
    });
    return () => {
      live = false;
    };
  }, [open, from, endpoint]);

  const shown = useMemo(() => {
    const words = q.toLocaleLowerCase("tr-TR").split(/\s+/).filter(Boolean);
    return (people ?? []).filter((p) => words.every((w) => `${p.label} ${p.detail}`.toLocaleLowerCase("tr-TR").includes(w)));
  }, [people, q]);
  const selectable = shown.filter((p) => !p.exists);
  const allPicked = selectable.length > 0 && selectable.every((p) => picked.has(p.id));

  function close(ids: string[] = []) {
    setDone(null);
    const p = new URLSearchParams(params);
    p.delete("copy");
    if (ids.length) p.set("added", ids.slice(-50).join(","));
    router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false });
  }

  async function submit() {
    setBusy(true);
    setError("");
    const body = classes ? { from, studentIds: [...picked], classroomId: classroomId || null } : { from, teacherIds: [...picked] };
    const r = await send<{ created: number; ids: string[]; skipped: string[] }>(endpoint, "POST", body);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
    if (r.data.skipped.length) return setDone(r.data);
    close(r.data.ids);
  }

  return (
    <Drawer
      open={open}
      title={`Başka birimden ${noun} ekle`}
      onClose={() => close()}
      footer={done ? <button type="button" className="btn-primary" onClick={() => close(done.ids)}>Tamam</button> : (
        <>
          <button type="button" className="btn-primary" disabled={busy || picked.size === 0} onClick={submit}>
            {picked.size ? `${picked.size} ${noun} ekle` : "Ekle"}
          </button>
          <button type="button" className="btn-secondary" onClick={() => close()}>Vazgeç</button>
        </>
      )}
    >
      {done ? (
        <div role="status" className="text-sm">
          <p><b>{done.created} {noun} eklendi.</b></p>
          <p className="mt-2 text-lead">Bu birimde zaten olduğu için atlananlar: {done.skipped.join(", ")}</p>
        </div>
      ) : <>
      <p className="mb-3 text-sm text-lead">
        Seçilenlerin bilgileri bu birime kopyalanır; iki kayıt birbirine bağlı olmaz. Sınav, yoklama ve not kopyalanmaz.
      </p>
      <label className="label">Birim
        <select className="input mt-1 w-full" value={from} onChange={(e) => setFrom(e.target.value)}>
          {units.map((u) => <option key={u.id} value={u.id}>{u.name}{u.detail ? ` · ${u.detail}` : ""}</option>)}
        </select>
      </label>
      {classes && (
        <label className="label mt-3 block">Bu birimdeki sınıfı
          <select className="input mt-1 w-full" value={classroomId} onChange={(e) => setClassroomId(e.target.value)}>
            <option value="">Sınıfsız</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      <input className="input mt-3 w-full" type="search" placeholder="Ad, numara ya da sınıf ara" aria-label="Ara" value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {!people && !error && <p className="mt-3 text-sm text-lead">Yükleniyor…</p>}
      {people && (
        <>
          <label className="mt-3 flex items-center gap-2 border-b border-rule pb-2 text-sm font-medium">
            <input type="checkbox" checked={allPicked} disabled={!selectable.length} onChange={() => setPicked((prev) => {
              const next = new Set(prev);
              for (const p of selectable) if (allPicked) next.delete(p.id); else next.add(p.id);
              return next;
            })} />
            Görünenlerin hepsi ({selectable.length})
          </label>
          <ul className="divide-y divide-rule/70 text-sm">
            {shown.map((p) => (
              <li key={p.id}>
                <label className={`flex items-start gap-2 py-2 ${p.exists ? "text-lead" : ""}`}>
                  <input type="checkbox" className="mt-0.5" disabled={p.exists} checked={picked.has(p.id)} onChange={() => setPicked((prev) => {
                    const next = new Set(prev);
                    if (next.has(p.id)) next.delete(p.id); else next.add(p.id);
                    return next;
                  })} />
                  <span className="min-w-0 flex-1">
                    {p.label}
                    <span className="block text-[13px] text-lead">{p.exists ? "Bu birimde zaten var" : p.detail}</span>
                  </span>
                </label>
              </li>
            ))}
            {!shown.length && <li className="py-3 text-lead">{people.length ? "Aramaya uyan kişi yok." : `Bu birimde ${noun} yok.`}</li>}
          </ul>
        </>
      )}
      </>}
    </Drawer>
  );
}
