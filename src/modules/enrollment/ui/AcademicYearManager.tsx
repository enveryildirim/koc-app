"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { send } from "@/shared/ui/request";
import { defaultAcademicDates } from "../academicYear";
import type { AcademicYearTransfer } from "../server";

const endpoint = "/api/org/academic-years";
type Choice = { id: string; name: string };

export function AcademicYearCreate({ initial }: { initial: number }) {
  const router = useRouter();
  const [year, setYear] = useState(initial);
  const [dates, setDates] = useState(defaultAcademicDates(initial));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const response = await send<{ id: string }>(endpoint, "POST", { year, ...dates });
    setBusy(false);
    if (!response.ok) return setError(response.error);
    router.push(`?year=${response.data.id}`);
    router.refresh();
  }

  return (
    <form className="card grid gap-3 p-4" onSubmit={create}>
      <h2 className="card-title">Yeni eğitim yılı</h2>
      <label className="grid gap-1 text-sm">Başlangıç yılı
        <input className="input" type="number" min={2000} max={2099} required value={year} onChange={(e) => {
          const value = Number(e.target.value);
          setYear(value);
          if (value >= 2000 && value <= 2099) setDates(defaultAcademicDates(value));
        }} />
      </label>
      <label className="grid gap-1 text-sm">Başlangıç tarihi
        <input className="input" type="date" required value={dates.startsOn} onChange={(e) => setDates({ ...dates, startsOn: e.target.value })} />
      </label>
      <label className="grid gap-1 text-sm">Bitiş tarihi
        <input className="input" type="date" required value={dates.endsOn} onChange={(e) => setDates({ ...dates, endsOn: e.target.value })} />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button className="btn-primary" disabled={busy}>Yılı oluştur</button>
    </form>
  );
}

export function AcademicYearActions({ id, label, sourceClasses, targetClasses, deletionBlocker }: {
  id: string; label: string; sourceClasses: Choice[]; targetClasses: Choice[]; deletionBlocker: string | null;
}) {
  const router = useRouter();
  const [status, setStatus] = useState({ message: "", error: false });
  const [busy, setBusy] = useState(false);
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");

  async function run(action: "activate" | "copy", body?: { source: string; target: string }) {
    setBusy(true);
    setStatus({ message: "", error: false });
    const r = await send(`${endpoint}/${id}/${action}`, "POST", body);
    setBusy(false);
    if (!r.ok) return setStatus({ message: r.error, error: true });
    setStatus({ message: action === "activate" ? "Eğitim yılı etkinleştirildi." : "Program ve yıllık plan şablonları kopyalandı.", error: false });
    router.refresh();
  }

  async function removeDraft() {
    if (!confirm(`${label} eğitim yılı taslağını silmek istiyor musunuz?`)) return;
    setBusy(true);
    setStatus({ message: "", error: false });
    const result = await send(`${endpoint}/${id}`, "DELETE");
    setBusy(false);
    if (!result.ok) return setStatus({ message: result.error, error: true });
    router.replace("/kurum/egitim-yillari");
    router.refresh();
  }

  return (
    <div className="mt-4 space-y-3 border-t border-rule pt-4">
      {sourceClasses.length > 0 && targetClasses.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-brand-700">Program ve plan şablonlarını kopyala</summary>
          <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => {
            e.preventDefault();
            void run("copy", { source, target });
          }}>
            <label className="grid gap-1 text-sm">Kaynak sınıf
              <select className="input" required value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">Sınıf seçin</option>
                {sourceClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Hedef sınıf
              <select className="input" required value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">Sınıf seçin</option>
                {targetClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <button className="btn-secondary" disabled={busy}>Şablonları kopyala</button>
          </form>
        </details>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => {
          if (confirm(`${label} çalışma yılı olsun mu? Güncel sınıf listeleri bu yıl için kaydedilen yerleşimleri gösterecek.`)) void run("activate");
        }}>Yılı etkinleştir</button>
        {!deletionBlocker && <button type="button" className="link-danger" disabled={busy} onClick={removeDraft}>Taslağı sil</button>}
      </div>
      {deletionBlocker && <p className="text-sm text-lead">{deletionBlocker}</p>}
      {status.message && <p role={status.error ? "alert" : "status"} className={`text-sm ${status.error ? "text-red-700" : "text-brand-700"}`}>{status.message}</p>}
    </div>
  );
}

export function AcademicYearTransferForm({ id, sourceId, preview }: { id: string; sourceId: string; preview: AcademicYearTransfer }) {
  const router = useRouter();
  const [rows, setRows] = useState(preview.students);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ message: "", error: false });
  const [query, setQuery] = useState("");
  const visible = rows.filter((r) => `${r.name} ${r.number} ${r.current ?? ""}`.toLocaleLowerCase("tr-TR").includes(query.trim().toLocaleLowerCase("tr-TR")));
  const placed = rows.filter((r) => r.classroomId || r.groupIds.length).length;

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus({ message: "", error: false });
    const r = await send<{ placed: number }>(`${endpoint}/${id}/transfer`, "PUT", {
      sourceId, students: rows.map(({ id, classroomId, groupIds }) => ({ id, classroomId, groupIds })),
    });
    setBusy(false);
    if (!r.ok) return setStatus({ message: r.error, error: true });
    setStatus({ message: `${r.data.placed} öğrencinin yeni yıl yerleşimi kaydedildi.`, error: false });
    router.refresh();
  }

  return (
    <form className="card overflow-hidden" onSubmit={save}>
      <div className="border-b border-rule bg-paper px-4 py-3">
        <h2 className="card-title">Öğrenci aktarım önizlemesi</h2>
        {preview.classrooms.length === 0
          ? <p className="mt-1 text-sm">Önce <Link className="font-semibold text-brand-700 underline" href={`/kurum/siniflar?year=${id}&new=1`}>yeni yılın sınıflarını açın</Link>.</p>
          : <p className="mt-1 text-sm text-lead">{placed}/{rows.length} öğrenci için yerleşim seçildi. Ana sınıfı ve ek grubu boş kalan öğrenciler aktarım dışında kalır.</p>}
        <input type="search" className="input mt-3 max-w-xs" aria-label="Öğrenci veya sınıf ara" placeholder="Öğrenci veya sınıf ara" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <ul className="divide-y divide-rule">
        {visible.map((student) => (
          <li key={student.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(8rem,1fr)_minmax(8rem,1fr)_minmax(8rem,1fr)]">
            <div><p className="font-medium">{student.name}</p><p className="text-xs text-lead">{student.number} · {student.current ?? "Ana sınıf yok"}</p></div>
            <label className="grid gap-1 text-xs">Yeni ana sınıf
              <select className="input" value={student.classroomId ?? ""} onChange={(e) => {
                const classroomId = e.target.value || null;
                setRows((all) => all.map((row) => row.id === student.id ? {
                  ...row, classroomId, groupIds: classroomId ? row.groupIds.filter((g) => g !== classroomId) : [],
                } : row));
              }}>
                <option value="">Ana sınıf seçilmedi</option>
                {preview.classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <details className="text-sm">
              <summary className="mt-2 cursor-pointer text-brand-700">Ek gruplar ({student.groupIds.length})</summary>
              <div className="mt-2 grid gap-1">
                {preview.classrooms.filter((c) => c.id !== student.classroomId).map((c) => (
                  <label key={c.id} className="flex items-center gap-2">
                    <input type="checkbox" checked={student.groupIds.includes(c.id)} onChange={(e) => {
                      const checked = e.target.checked;
                      setRows((all) => all.map((row) => row.id === student.id ? {
                        ...row, groupIds: checked ? [...row.groupIds, c.id] : row.groupIds.filter((g) => g !== c.id),
                      } : row));
                    }} />{c.name}
                  </label>
                ))}
              </div>
            </details>
          </li>
        ))}
      </ul>
      {!visible.length && <p className="px-4 py-3 text-sm text-lead">Gösterilecek öğrenci yok.</p>}
      <div className="flex flex-wrap items-center gap-3 border-t border-rule px-4 py-3">
        <button className="btn-primary" disabled={busy || !rows.length || (!preview.classrooms.length && !placed)}>Yerleşimleri kaydet</button>
        {status.message && <p role={status.error ? "alert" : "status"} className={`text-sm ${status.error ? "text-red-700" : "text-brand-700"}`}>{status.message}</p>}
      </div>
    </form>
  );
}
