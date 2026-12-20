"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { AOL_ITEM_STATUS_LABELS, AOL_SYNC_DELAY_SECONDS, AOL_SYNC_SECONDS_PER_STUDENT } from "../aol-sync";
import type { aolSyncStatus, importAolSync } from "../internal/aol-sync";

type Job = NonNullable<Awaited<ReturnType<typeof aolSyncStatus>>>;
type Preview = Awaited<ReturnType<typeof importAolSync>>;
type Year = { id: string; year: number; active: boolean };

const courseLabels = { add: "Eklenecek", update: "Güncellenecek", same: "Aynı", remove: "Kaldırılacak" } as const;
const scoreLabels = { add: "Eklenecek", update: "Güncellenecek", same: "Aynı" } as const;
const statusTone = { waiting: "text-lead", running: "text-sky-700", done: "text-emerald-700", failed: "text-red-700" } as const;

export default function AolSync({ years, initial }: { years: Year[]; initial: Job | null }) {
  const [job, setJob] = useState<Job | null>(initial);
  const [starting, setStarting] = useState(!initial);
  const running = job?.status === "running";

  const refresh = useCallback(async () => {
    const result = await send<{ job: Job | null }>("/api/org/aol-sync", "GET");
    if (result.ok) setJob(result.data.job);
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void refresh(), 2000);
    return () => clearInterval(timer);
  }, [running, refresh]);

  return (
    <div className="max-w-5xl space-y-4">
      {(starting || !job) && !running ? (
        <StartForm onStarted={async () => { setStarting(false); await refresh(); }} onCancel={job ? () => setStarting(false) : undefined} />
      ) : job && (
        <>
          <Progress job={job} onCancelled={refresh} onRestart={() => setStarting(true)} />
          {!running && job.done > 0 && <ImportPanel key={job.id} job={job} years={years} />}
        </>
      )}
    </div>
  );
}

function StartForm({ onStarted, onCancel }: { onStarted: () => Promise<void>; onCancel?: () => void }) {
  const [mode, setMode] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).length;
  const [min, max] = AOL_SYNC_DELAY_SECONDS;

  async function start() {
    setBusy(true);
    setError("");
    const body = new FormData();
    if (mode === "file" && file) body.set("file", file);
    if (mode === "text") body.set("text", text);
    const result = await send<{ id: string }>("/api/org/aol-sync", "POST", body);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setText("");
    setFile(null);
    await onStarted();
  }

  return (
    <form className="card space-y-4 p-4" onSubmit={(e) => { e.preventDefault(); void start(); }}>
      <h2 className="font-semibold">1 · Öğrenci listesi</h2>
      <div className="inline-flex rounded-lg bg-mist p-0.5 text-[13px]" role="group" aria-label="Liste kaynağı">
        {([["file", "Excel / CSV dosyası"], ["text", "Yapıştır"]] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}
            className={`rounded-md px-3 py-1 ${mode === value ? "bg-surface font-medium text-graphite ring-1 ring-rule" : "text-lead hover:text-graphite"}`}>
            {label}
          </button>
        ))}
      </div>
      {mode === "file" ? (
        <label className="grid max-w-md gap-1 text-sm">Dosya
          <input className="input" type="file" accept=".xlsx,.csv,.txt" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
      ) : (
        <label className="grid gap-1 text-sm">T.C. ve şifreler
          <textarea className="input min-h-36 font-mono" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoComplete="off"
            placeholder={"12345678901\tsifre1\n23456789012\tsifre2"} />
          {lines > 0 && <span className="text-lead">{lines} satır · tahmini süre yaklaşık {Math.max(1, Math.round((lines * (AOL_SYNC_SECONDS_PER_STUDENT + (min + max) / 2)) / 60))} dakika</span>}
        </label>
      )}
      <p className="text-sm text-lead">
        Sütunlar: <strong>T.C.</strong> (ya da AÖL kullanıcı adı) ve <strong>Şifre</strong>. Başa <strong>Öğrenci No</strong> eklenirse öğrenci kurum numarasıyla, eklenmezse AÖL&apos;deki adıyla eşleştirilir.
        Başlık satırı olabilir. Şifreler kaydedilmez, yalnızca aktarım süresince bellekte tutulur.
      </p>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        Öğrencilerden ya da velilerinden, AÖL bilgileriyle kurum adına bilgi alınması için izin alındı.
      </label>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy || !consent || (mode === "file" ? !file : !text.trim())}>{busy ? "Başlatılıyor…" : "Aktarımı başlat"}</button>
        {onCancel && <button type="button" className="btn-secondary" onClick={onCancel}>Son aktarıma dön</button>}
      </div>
      <p className="text-xs text-lead">Öğrenciler sırayla çekilir, aralarında {min}–{max} sn beklenir. Sayfadan ayrılabilirsiniz; aktarım sunucuda sürer.</p>
    </form>
  );
}

function Progress({ job, onCancelled, onRestart }: { job: Job; onCancelled: () => Promise<void>; onRestart: () => void }) {
  const [busy, setBusy] = useState(false);
  const [onlyFailed, setOnlyFailed] = useState(false);
  const running = job.status === "running";
  const finished = job.done + job.failed;
  const items = onlyFailed ? job.items.filter((i) => i.status === "failed") : job.items;

  async function cancel() {
    setBusy(true);
    await send("/api/org/aol-sync/cancel", "POST");
    setBusy(false);
    await onCancelled();
  }

  return (
    <section className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">
          {running ? "2 · Aktarım sürüyor" : job.status === "cancelled" ? "Aktarım durduruldu" : "Aktarım bitti"}
        </h2>
        {running ? <button type="button" className="btn-secondary" disabled={busy} onClick={() => void cancel()}>Durdur</button> :
          <button type="button" className="btn-secondary" onClick={onRestart}>Yeni aktarım</button>}
      </div>
      <div className="h-2 overflow-hidden rounded bg-rule" role="progressbar" aria-valuemin={0} aria-valuemax={job.total} aria-valuenow={finished}>
        <div className="h-full bg-emerald-600 transition-all" style={{ width: `${(finished / Math.max(1, job.total)) * 100}%` }} />
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <li>Toplam <strong>{job.total}</strong></li>
        <li>Alındı <strong>{job.done}</strong></li>
        <li>Alınamadı <strong className={job.failed ? "text-red-700" : ""}>{job.failed}</strong></li>
        {job.terms.length > 0 && <li>AÖL dönemi {job.terms.map((t) => `${t.term} (${t.count})`).join(", ")}</li>}
      </ul>
      {job.issues.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-amber-800">Listede atlanan {job.issues.length} satır</summary>
          <ul className="mt-1 space-y-1 text-sm text-amber-800">{job.issues.map((i) => <li key={i.line}>{i.line}. satır · {i.message}</li>)}</ul>
        </details>
      )}
      {job.failed > 0 && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyFailed} onChange={(e) => setOnlyFailed(e.target.checked)} /> Yalnızca alınamayanlar
        </label>
      )}
      <div className="max-h-96 overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-white text-left text-lead">
            <tr><th className="py-1 pr-3 font-medium">Satır</th><th className="pr-3 font-medium">Öğrenci No</th><th className="pr-3 font-medium">T.C.</th><th className="pr-3 font-medium">AÖL&apos;deki adı</th><th className="pr-3 font-medium">Durum</th><th className="pr-3 text-right font-medium">Ders</th><th className="text-right font-medium">Puan</th></tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {items.map((item) => (
              <tr key={item.line}>
                <td className="py-1 pr-3 tabular-nums">{item.line}</td>
                <td className="pr-3">{item.studentNo}</td>
                <td className="pr-3 font-mono">{item.masked}</td>
                <td className="pr-3">{item.studentName}</td>
                <td className={`pr-3 ${statusTone[item.status]}`}>{!running && item.status === "waiting" ? "Çekilmedi" : AOL_ITEM_STATUS_LABELS[item.status]}{item.error && ` · ${item.error}`}</td>
                <td className="pr-3 text-right tabular-nums">{item.status === "done" ? item.courseCount : ""}</td>
                <td className="text-right tabular-nums">{item.status === "done" ? item.scoreCount : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ImportPanel({ job, years }: { job: Job; years: Year[] }) {
  const router = useRouter();
  const suggested = job.suggestion;
  const [academicYearId, setYear] = useState(suggested?.academicYearId ?? years.find((y) => y.active)?.id ?? years[0]?.id ?? "");
  const [term, setTerm] = useState(String(suggested?.term ?? 1));
  const [createMissingSubjects, setCreate] = useState(false);
  const [replace, setReplace] = useState(false);
  const [students, setStudents] = useState<Record<number, string>>({});
  const [subjects, setSubjects] = useState<Record<number, string>>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [stale, setStale] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function change() { setStale(true); setError(""); }

  async function submit(approval?: string) {
    setBusy(true);
    setError("");
    const result = await send<Preview>("/api/org/aol-sync/import", "POST", { academicYearId, term, students, subjects, createMissingSubjects, replace, approval });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setPreview(result.data);
    setStale(false);
    if (result.data.saved) router.refresh();
  }

  const saved = preview?.saved && !stale;
  return (
    <section className="card space-y-4 p-4">
      <h2 className="font-semibold">3 · Kayda aktar</h2>
      {suggested && !suggested.academicYearId && (
        <p className="text-sm text-amber-800">AÖL dönemine karşılık gelen eğitim yılı bulunamadı; eğitim yılını seçin.</p>
      )}
      <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">Eğitim yılı
          <select className="input" value={academicYearId} onChange={(e) => { setYear(e.target.value); change(); }}>
            {years.map((y) => <option key={y.id} value={y.id}>{y.year}–{y.year + 1}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Kayıt dönemi
          <select className="input" value={term} onChange={(e) => { setTerm(e.target.value); change(); }}>
            {[1, 2, 3].map((v) => <option key={v} value={v}>{v}. dönem</option>)}
          </select>
        </label>
        <button type="button" className="btn-primary" onClick={() => void submit()}>{preview ? "Önizlemeyi yenile" : "Önizle"}</button>
      </fieldset>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={createMissingSubjects} disabled={busy} onChange={(e) => { setCreate(e.target.checked); change(); }} />
        Katalogda olmayan dersleri oluştur
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={replace} disabled={busy} onChange={(e) => { setReplace(e.target.checked); change(); }} />
        AÖL&apos;de artık görünmeyen dönem derslerini kaldır (yalnızca bu aktarımda bilgisi alınan öğrenciler)
      </label>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}

      {preview && (
        <>
          <details open={!preview.approval}>
            <summary className="cursor-pointer text-sm font-semibold">Öğrenci ve ders eşleştirmeleri</summary>
            <div className="mt-3 grid items-start gap-4 md:grid-cols-2">
              <div className="grid max-h-96 gap-2 overflow-auto">
                {preview.studentMatches.map((row) => (
                  <label key={row.row} className="grid gap-1 text-sm">
                    {row.name}{row.no && ` · No ${row.no}`}{row.byName && " · ada göre öneri"}
                    <select className="input" disabled={busy} value={students[row.row] ?? row.id} onChange={(e) => { setStudents((o) => ({ ...o, [row.row]: e.target.value })); change(); }}>
                      <option value="">Öğrenci seçin</option>
                      {preview.students.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.studentNo}</option>)}
                    </select>
                  </label>
                ))}
              </div>
              <div className="grid max-h-96 gap-2 overflow-auto">
                {preview.subjectMatches.map((row) => (
                  <label key={row.row} className="grid gap-1 text-sm">
                    {row.code} · {row.name}
                    <select className="input" disabled={busy} value={subjects[row.row] ?? row.id} onChange={(e) => {
                      const id = e.target.value;
                      setSubjects((o) => { const next = { ...o }; if (id) next[row.row] = id; else delete next[row.row]; return next; });
                      change();
                    }}>
                      <option value="">{row.create ? "Katalogda oluşturulacak" : "Katalog dersi seçin"}</option>
                      {preview.subjects.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          </details>

          {!!preview.issues.length && (
            <ul className="max-h-48 space-y-1 overflow-auto text-sm">
              {preview.issues.map((issue, i) => <li key={i} className={issue.blocking ? "text-red-700" : "text-amber-800"}>{issue.message}</li>)}
            </ul>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold">Dönem dersleri</h3>
              <ul className="flex flex-wrap gap-x-4 text-sm">
                {(Object.keys(courseLabels) as (keyof typeof courseLabels)[]).map((a) => <li key={a}>{courseLabels[a]} <strong>{preview.counts[a]}</strong></li>)}
              </ul>
              <details open={preview.counts.remove > 0 && !saved}>
                <summary className="cursor-pointer text-sm">Satırlar</summary>
                <ul className="mt-1 max-h-64 divide-y divide-rule overflow-auto text-sm">
                  {preview.changes.filter((r) => r.action !== "same").map((r, i) => <li className="py-1" key={i}>{courseLabels[r.action]} · {r.student} · {r.code} {r.subject}</li>)}
                </ul>
              </details>
            </div>
            <div>
              <h3 className="text-sm font-semibold">Resmî puanlar</h3>
              <ul className="flex flex-wrap gap-x-4 text-sm">
                {(Object.keys(scoreLabels) as (keyof typeof scoreLabels)[]).map((a) => <li key={a}>{scoreLabels[a]} <strong>{preview.scores.counts[a]}</strong></li>)}
              </ul>
              <details>
                <summary className="cursor-pointer text-sm">Satırlar</summary>
                <ul className="mt-1 max-h-64 divide-y divide-rule overflow-auto text-sm">
                  {preview.scores.changes.filter((r) => r.action !== "same").map((r, i) => (
                    <li className="py-1" key={i}>{r.student} · {r.code} {r.subject} · {r.before === undefined || r.before === null ? "" : `${r.before} → `}<strong>{r.after}</strong></li>
                  ))}
                </ul>
              </details>
            </div>
          </div>

          {saved ? <p className="text-sm font-medium text-emerald-700">Kaydedildi. Öğrenci profillerinde dönem dersleri ve puanlar görünür.</p> : (
            <button type="button" className="btn-primary" disabled={busy || stale || !preview.approval} onClick={() => preview.approval && void submit(preview.approval)}>Kaydet</button>
          )}
          {stale && !saved && <p className="text-xs text-lead">Seçimler değişti; kaydetmeden önce önizlemeyi yenileyin.</p>}
        </>
      )}
    </section>
  );
}
