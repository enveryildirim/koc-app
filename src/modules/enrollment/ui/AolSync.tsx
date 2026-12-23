"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { foldName } from "@/modules/catalog";
import { send } from "@/shared/ui/request";
import { AOL_ITEM_STATUS_LABELS, AOL_SYNC_DELAY_SECONDS, AOL_SYNC_MAX_STUDENTS, AOL_SYNC_SECONDS_PER_STUDENT } from "../aol-sync";
import type { aolLoginRoster, aolSyncStatus, importAolLogins, importAolSync } from "../internal/aol-sync";

type Job = NonNullable<Awaited<ReturnType<typeof aolSyncStatus>>>;
type Roster = Awaited<ReturnType<typeof aolLoginRoster>>;
type Preview = Awaited<ReturnType<typeof importAolSync>>;
type Year = { id: string; year: number; active: boolean };

const courseLabels = { add: "Eklenecek", update: "Güncellenecek", same: "Aynı", remove: "Kaldırılacak" } as const;
const scoreLabels = { add: "Eklenecek", update: "Güncellenecek", same: "Aynı" } as const;
const statusTone = { waiting: "text-lead", running: "text-sky-700", done: "text-emerald-700", failed: "text-red-700" } as const;
const dateTime = new Intl.DateTimeFormat("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function AolSync({ years, initial, roster, graduationRequired }: { years: Year[]; initial: Job | null; roster: Roster; graduationRequired: number }) {
  const router = useRouter();
  const [job, setJob] = useState<Job | null>(initial);
  const running = job?.status === "running";
  const wasRunning = useRef(running);

  const refresh = useCallback(async () => {
    const result = await send<{ job: Job | null }>("/api/org/aol-sync", "GET");
    if (result.ok) setJob(result.data.job);
  }, []);

  useEffect(() => {
    // İş bitince öğrenci listesindeki "son aktarım" bilgisi yenilensin
    if (wasRunning.current && !running) router.refresh();
    wasRunning.current = running;
    if (!running) return;
    const timer = setInterval(() => void refresh(), 2000);
    return () => clearInterval(timer);
  }, [running, refresh, router]);

  return (
    <div className="max-w-6xl space-y-4">
      {job && <Progress job={job} onCancelled={refresh} />}
      {job && !running && job.done > 0 && <ImportPanel key={job.id} job={job} years={years} graduationRequired={graduationRequired} />}
      <StudentPicker roster={roster} running={running} onStarted={refresh} />
    </div>
  );
}

function StudentPicker({ roster, running, onStarted }: { roster: Roster; running: boolean; onStarted: () => Promise<void> }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "with" | "without" | "failed">("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const withLogin = roster.filter((s) => s.login).length;

  const visible = useMemo(() => {
    const q = foldName(query);
    return roster.filter((s) =>
      (!q || foldName(`${s.name} ${s.studentNo} ${s.classroom}`).includes(q)) &&
      (filter === "all" || (filter === "with" ? !!s.login : filter === "without" ? !s.login : !!s.login?.lastSyncError)));
  }, [roster, query, filter]);
  const selectable = visible.filter((s) => s.login);
  const allSelected = selectable.length > 0 && selectable.every((s) => selected.has(s.id));
  const chosen = roster.filter((s) => s.login && selected.has(s.id));
  const [min, max] = AOL_SYNC_DELAY_SECONDS;
  const minutes = Math.max(1, Math.round((chosen.length * (AOL_SYNC_SECONDS_PER_STUDENT + (min + max) / 2)) / 60));

  function toggle(id: string, on: boolean) {
    setSelected((old) => { const next = new Set(old); if (on) next.add(id); else next.delete(id); return next; });
  }

  async function start() {
    setBusy(true);
    setError("");
    const result = await send("/api/org/aol-sync", "POST", { studentIds: chosen.map((s) => s.id) });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setSelected(new Set());
    await onStarted();
  }

  async function remove(id: string) {
    if (!confirm("Bu öğrencinin AÖL bilgisi silinsin mi?")) return;
    const result = await send(`/api/org/aol-sync/logins/${id}`, "DELETE");
    if (!result.ok) return setError(result.error);
    toggle(id, false);
    router.refresh();
  }

  return (
    <section className="card space-y-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Öğrenciler</h2>
        <p className="text-sm text-lead">{roster.length} öğrenci · {withLogin} öğrencinin AÖL bilgisi kayıtlı</p>
      </div>
      <LoginUpload open={withLogin === 0} />
      <div className="flex flex-wrap items-center gap-2">
        <input className="input w-64" type="search" placeholder="Ad, numara ya da sınıf…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Süzgeç">
          <option value="all">Tümü</option>
          <option value="with">AÖL bilgisi olanlar</option>
          <option value="without">AÖL bilgisi olmayanlar</option>
          <option value="failed">Son aktarımı başarısız</option>
        </select>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {withLogin > 0 && chosen.length < withLogin && (
            <button type="button" className="btn-secondary" disabled={running} onClick={() => setSelected(new Set(roster.filter((s) => s.login).map((s) => s.id)))}>
              AÖL bilgisi olan herkesi seç ({withLogin})
            </button>
          )}
          {chosen.length > 0 && <span className="text-sm text-lead">{chosen.length} seçili · yaklaşık {minutes} dk</span>}
          <button type="button" className="btn-primary" disabled={busy || running || !chosen.length || chosen.length > AOL_SYNC_MAX_STUDENTS} onClick={() => void start()}>
            {running ? "Aktarım sürüyor…" : busy ? "Başlatılıyor…" : "Seçilenleri AÖL'den aktar"}
          </button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      <div className="max-h-[32rem] overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-white text-left text-lead">
            <tr>
              <th className="w-8 py-1"><input type="checkbox" aria-label="AÖL bilgisi olanların hepsini seç" checked={allSelected} disabled={!selectable.length}
                onChange={(e) => setSelected((old) => { const next = new Set(old); for (const s of selectable) if (e.target.checked) next.add(s.id); else next.delete(s.id); return next; })} /></th>
              <th className="pr-3 font-medium">No</th><th className="pr-3 font-medium">Ad Soyad</th><th className="pr-3 font-medium">Sınıf</th>
              <th className="pr-3 font-medium">AÖL okul no</th><th className="pr-3 font-medium">Son aktarım</th><th />
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {visible.map((s) => (
              <tr key={s.id} className={selected.has(s.id) ? "bg-brand-50/40" : ""}>
                <td className="py-1.5 align-top"><input type="checkbox" aria-label={`${s.name} seç`} disabled={!s.login} checked={selected.has(s.id)} onChange={(e) => toggle(s.id, e.target.checked)} /></td>
                <td className="pr-3 align-top tabular-nums">{s.studentNo}</td>
                <td className="pr-3 align-top font-medium">{s.name}</td>
                <td className="pr-3 align-top text-lead">{s.classroom}</td>
                <td className="pr-3 align-top">
                  {editing === s.id ? <LoginForm studentId={s.id} onDone={() => { setEditing(null); router.refresh(); }} onCancel={() => setEditing(null)} /> :
                    s.login ? <span className="tabular-nums">{s.login.schoolNo}</span> : <span className="text-lead">Yok</span>}
                </td>
                <td className="pr-3 align-top">
                  {!s.login?.lastSyncAt ? <span className="text-lead">—</span> : (
                    <>
                      <span className={s.login.lastSyncError ? "text-red-700" : "text-emerald-700"}>{s.login.lastSyncError || "Alındı"}</span>
                      <span className="text-lead"> · {dateTime.format(new Date(s.login.lastSyncAt))}</span>
                      {s.login.nameMismatch && <div className="text-amber-800">AÖL&apos;deki adı: {s.login.lastAolName}</div>}
                    </>
                  )}
                </td>
                <td className="whitespace-nowrap text-right align-top">
                  {editing !== s.id && (
                    <>
                      <button type="button" className="text-sm underline-offset-2 hover:underline" onClick={() => setEditing(s.id)}>{s.login ? "Değiştir" : "Ekle"}</button>
                      {s.login && <button type="button" className="ml-3 text-sm text-red-700 underline-offset-2 hover:underline" onClick={() => void remove(s.id)}>Sil</button>}
                    </>
                  )}
                </td>
              </tr>
            ))}
            {!visible.length && <tr><td colSpan={7} className="py-4 text-center text-lead">Öğrenci yok.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-lead">Öğrenciler sırayla çekilir, aralarında {min}–{max} sn beklenir. Sayfadan ayrılabilirsiniz; aktarım sunucuda sürer.</p>
    </section>
  );
}

function LoginForm({ studentId, onDone, onCancel }: { studentId: string; onDone: () => void; onCancel: () => void }) {
  const [schoolNo, setSchoolNo] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    setError("");
    const result = await send(`/api/org/aol-sync/logins/${studentId}`, "PUT", { schoolNo, password });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone();
  }

  return (
    <form className="grid gap-1.5" autoComplete="off" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="flex flex-wrap gap-1.5">
        <input className="input w-36" inputMode="numeric" placeholder="AÖL okul no" aria-label="AÖL okul numarası" value={schoolNo} onChange={(e) => setSchoolNo(e.target.value)} autoFocus />
        <input className="input w-32" type="password" autoComplete="new-password" placeholder="Şifre" aria-label="AÖL şifresi" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="btn-primary" disabled={busy || !schoolNo || !password}>Kaydet</button>
        <button type="button" className="btn-secondary" onClick={onCancel}>Vazgeç</button>
      </div>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </form>
  );
}

function LoginUpload({ open }: { open: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Awaited<ReturnType<typeof importAolLogins>> | null>(null);

  async function upload() {
    setBusy(true);
    setError("");
    setResult(null);
    const body = new FormData();
    if (mode === "file" && file) body.set("file", file);
    if (mode === "text") body.set("text", text);
    const res = await send<Awaited<ReturnType<typeof importAolLogins>>>("/api/org/aol-sync/logins/import", "POST", body);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setResult(res.data);
    setText("");
    router.refresh();
  }

  return (
    <details open={open} className="rounded-lg border border-rule p-3">
      <summary className="cursor-pointer text-sm font-medium">AÖL bilgilerini toplu yükle</summary>
      <form className="mt-3 space-y-3" autoComplete="off" onSubmit={(e) => { e.preventDefault(); void upload(); }}>
        <div className="inline-flex rounded-lg bg-mist p-0.5 text-[13px]" role="group" aria-label="Liste kaynağı">
          {([["file", "Excel / CSV dosyası"], ["text", "Yapıştır"]] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}
              className={`rounded-md px-3 py-1 ${mode === value ? "bg-surface font-medium text-graphite ring-1 ring-rule" : "text-lead hover:text-graphite"}`}>
              {label}
            </button>
          ))}
        </div>
        {mode === "file" ? (
          <input className="input block max-w-md" type="file" accept=".xlsx,.csv,.txt" aria-label="Dosya" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        ) : (
          <textarea className="input min-h-28 w-full font-mono" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoComplete="off"
            aria-label="Öğrenci No, AÖL okul no ve şifreler" placeholder={"5001\t123456\tsifre1\n5002\t234567\tsifre2"} />
        )}
        <p className="text-sm text-lead">
          Sütunlar: <strong>Öğrenci No</strong> (bizdeki kurum numarası), <strong>Okul No</strong> (AÖL okul numarası) ve <strong>Şifre</strong>. Başlık satırı olabilir.
          Öğrenci kurum numarasıyla bulunur; bilgisi olan öğrencinin bilgisi yenisiyle değişir. Şifre şifreli saklanır ve ekranda gösterilmez.
        </p>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          Öğrencilerden ya da velilerinden, AÖL bilgilerinin saklanması ve kurum adına bilgi alınması için izin alındı.
        </label>
        {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
        {result && (
          <div className="text-sm">
            <p className="font-medium text-emerald-700">{result.saved} öğrencinin AÖL bilgisi kaydedildi.</p>
            {result.issues.length > 0 && <ul className="mt-1 max-h-40 space-y-0.5 overflow-auto text-amber-800">{result.issues.map((i, n) => <li key={n}>{i.line}. satır · {i.message}</li>)}</ul>}
          </div>
        )}
        <button className="btn-primary" disabled={busy || !consent || (mode === "file" ? !file : !text.trim())}>{busy ? "Kaydediliyor…" : "Bilgileri kaydet"}</button>
      </form>
    </details>
  );
}

function Progress({ job, onCancelled }: { job: Job; onCancelled: () => Promise<void> }) {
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
        <h2 className="font-semibold">{running ? "Aktarım sürüyor" : job.status === "cancelled" ? "Aktarım durduruldu" : "Son aktarım"}</h2>
        {running && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void cancel()}>Durdur</button>}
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
      {job.issues.length > 0 && <ul className="space-y-0.5 text-sm text-amber-800">{job.issues.map((i, n) => <li key={n}>{i.message}</li>)}</ul>}
      {job.failed > 0 && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyFailed} onChange={(e) => setOnlyFailed(e.target.checked)} /> Yalnızca alınamayanlar
        </label>
      )}
      <div className="max-h-80 overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-white text-left text-lead">
            <tr><th className="py-1 pr-3 font-medium">No</th><th className="pr-3 font-medium">Ad Soyad</th><th className="pr-3 font-medium">AÖL okul no</th><th className="pr-3 font-medium">Durum</th><th className="pr-3 text-right font-medium">Ders</th><th className="pr-3 text-right font-medium">Puan</th><th className="pr-3 text-right font-medium">Kredi</th><th className="text-right font-medium">Sınav oturumu</th></tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {items.map((item) => (
              <tr key={item.line}>
                <td className="py-1 pr-3 tabular-nums">{item.studentNo}</td>
                <td className="pr-3">{item.name}{item.nameMismatch && <span className="block text-amber-800">AÖL&apos;deki adı: {item.aolName}</span>}</td>
                <td className="pr-3 tabular-nums">{item.schoolNo}</td>
                <td className={`pr-3 ${statusTone[item.status]}`}>
                  {!running && item.status === "waiting" ? "Çekilmedi" : AOL_ITEM_STATUS_LABELS[item.status]}{item.error && ` · ${item.error}`}
                  {!!item.warnings?.length && <span className="block text-amber-800">{item.warnings.join(", ")}</span>}
                </td>
                <td className="pr-3 text-right tabular-nums">{item.status === "done" ? item.courseCount : ""}</td>
                <td className="pr-3 text-right tabular-nums">{item.status === "done" ? item.scoreCount : ""}</td>
                <td className="pr-3 text-right tabular-nums">{item.status === "done" ? item.earnedCredit ?? "—" : ""}</td>
                <td className="text-right tabular-nums">{item.status === "done" ? item.sessionCount || "—" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ImportPanel({ job, years, graduationRequired }: { job: Job; years: Year[]; graduationRequired: number }) {
  const router = useRouter();
  const suggested = job.suggestion;
  const [academicYearId, setYear] = useState(suggested?.academicYearId ?? years.find((y) => y.active)?.id ?? years[0]?.id ?? "");
  const [term, setTerm] = useState(String(suggested?.term ?? 1));
  const hasScores = job.resultTerms.length > 0;
  const [mode, setMode] = useState<"courses" | "scores">("courses");
  const [updateCredits, setUpdateCredits] = useState(true);
  /** Puan amacında dönem, AÖL'de sonucu olan en yeni dönemden önerilir. */
  function chooseMode(value: "courses" | "scores") {
    setMode(value);
    const suggestion = value === "scores" ? job.resultTerms[0] : null;
    const m = suggestion && /^(\d{4})-([1-3])$/.exec(suggestion);
    const y = m && years.find((x) => x.year === Number(m[1]));
    if (m && y) { setYear(y.id); setTerm(m[2]); }
    else if (value === "courses" && suggested) { if (suggested.academicYearId) setYear(suggested.academicYearId); setTerm(String(suggested.term)); }
    change();
  }
  const [createMissingSubjects, setCreate] = useState(false);
  const [replace, setReplace] = useState(false);
  const [subjects, setSubjects] = useState<Record<number, string>>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [stale, setStale] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function change() { setStale(true); setError(""); }

  async function submit(approval?: string) {
    setBusy(true);
    setError("");
    const result = await send<Preview>("/api/org/aol-sync/import", "POST", { mode, academicYearId, term, subjects, createMissingSubjects, replace, updateCredits, approval });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setPreview(result.data);
    setStale(false);
    if (result.data.saved) router.refresh();
  }

  const saved = preview?.saved && !stale;
  const unmatchedSubjects = preview?.subjectMatches.filter((row) => !row.id && !row.create) ?? [];
  return (
    <section className="card space-y-4 p-4">
      <h2 className="font-semibold">Kayda aktar</h2>
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Ne kaydedilecek" className="inline-flex rounded-lg bg-mist p-1 text-sm">
          {([["courses", "Dönem dersleri"], ["scores", "Resmî puanlar"]] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={mode === value} disabled={busy || (value === "scores" && !hasScores)}
              onClick={() => chooseMode(value)}
              className={`rounded-md px-3 py-1 disabled:opacity-50 ${mode === value ? "bg-surface font-medium text-graphite ring-1 ring-rule" : "text-lead hover:text-graphite"}`}>
              {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-lead">
          {mode === "courses" ? "Dönem başında: öğrencilerin dersleri yazılır, puanlara dokunulmaz."
            : "Resmî sınavdan sonra: yalnızca puanlar yazılır, dönem derslerine dokunulmaz."}
          {mode === "scores" && hasScores && ` Sonucu olan dönemler: ${job.resultTerms.join(", ")}.`}
          {!hasScores && " Bu aktarımda açıklanmış puan yok."}
        </p>
      </div>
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
      {mode === "courses" && <>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={replace} disabled={busy} onChange={(e) => { setReplace(e.target.checked); change(); }} />
        AÖL&apos;de artık görünmeyen dönem derslerini kaldır (yalnızca bu aktarımda bilgisi alınan öğrenciler)
      </label>
      </>}
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={updateCredits} disabled={busy} onChange={(e) => { setUpdateCredits(e.target.checked); change(); }} />
        Kazanılan krediyi AÖL&apos;deki toplamdan güncelle (önceki kredi, kredi ekranındaki toplam AÖL&apos;dekine eşit olacak şekilde hesaplanır)
      </label>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}

      {preview && (
        <>
          {preview.termMismatch && <p role="alert" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">{preview.termMismatch} Doğru dönemi seçtiğinizden emin olun.</p>}
          <details open={unmatchedSubjects.length > 0}>
            <summary className="cursor-pointer text-sm font-semibold">Ders eşleştirmeleri{unmatchedSubjects.length > 0 && ` · ${unmatchedSubjects.length} ders eşleşmedi`}</summary>
            <div className="mt-3 grid max-h-96 gap-2 overflow-auto md:grid-cols-2">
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
          </details>

          {!!preview.warnings.length && (
            <details>
              <summary className="cursor-pointer text-sm text-amber-800">{preview.warnings.length} öğrencide bazı AÖL sayfaları okunamadı</summary>
              <ul className="mt-1 max-h-40 overflow-auto text-sm text-amber-800">{preview.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
            </details>
          )}
          {!!preview.issues.length && (
            <ul className="max-h-48 space-y-1 overflow-auto text-sm">
              {preview.issues.map((issue, i) => <li key={i} className={issue.blocking ? "text-red-700" : "text-amber-800"}>{issue.message}</li>)}
            </ul>
          )}

          <div>
            {preview.mode === "courses" ? <div>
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
            </div> : <div>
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
            </div>}
          </div>

          <ul className="space-y-0.5 text-sm">
            {updateCredits && <li>Kredi: {preview.credits.students} öğrencinin AÖL toplam kredisi alındı, <strong>{preview.credits.changes}</strong> öğrencide önceki kredi değişecek.</li>}
            {preview.credits.aolRequired && preview.credits.aolRequired !== graduationRequired && (
              <li className="text-amber-800">AÖL&apos;ye göre mezuniyet için {preview.credits.aolRequired} kredi gerekiyor; birim ayarı {graduationRequired}.{" "}
                <Link href="/kurum/hazirlik?view=kredi&settings=1" target="_blank" className="underline">Mezuniyet ayarını düzelt</Link> (yeni sekmede açılır)</li>
            )}
            {preview.sessions.students > 0 && <li>Sınav giriş belgesi: {preview.sessions.students} öğrencinin oturumları alındı, <strong>{preview.sessions.changes}</strong> öğrencide güncellenecek.</li>}
          </ul>

          {saved ? <p className="text-sm font-medium text-emerald-700">
            {preview.mode === "courses" ? "Kaydedildi. Dönem dersleri öğrenci profillerinde ve dönem denemesi hazırlığında görünür."
              : "Kaydedildi. Resmî puanlar Hazırlık sayfasında denemelerle karşılaştırılır."}
          </p> : (
            <button type="button" className="btn-primary" disabled={busy || stale || !preview.approval} onClick={() => preview.approval && void submit(preview.approval)}>Kaydet</button>
          )}
          {stale && !saved && <p className="text-xs text-lead">Seçimler değişti; kaydetmeden önce önizlemeyi yenileyin.</p>}
          {!stale && !saved && !preview.approval && !preview.issues.some((i) => i.blocking) && <p className="text-xs text-lead">Kaydedilecek değişiklik yok.</p>}
        </>
      )}
    </section>
  );
}
