"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import ExportButton from "@/shared/ui/ExportButton";
import { send } from "@/shared/ui/request";
import type { importPeriodCourses } from "../internal/period-course-import";
import { PERIOD_COURSE_HEADERS, PERIOD_COURSE_SHEET } from "../period-course-template";

type Preview = Awaited<ReturnType<typeof importPeriodCourses>>;
type Action = keyof Preview["counts"];
const labels: Record<Action, string> = { add: "Eklenecek", update: "Güncellenecek", same: "Aynı", remove: "Kaldırılacak" };
const WAITING = -1;

export default function PeriodCourseImport({ years }: { years: { id: string; year: number; active: boolean }[] }) {
  const router = useRouter();
  const [academicYearId, setYear] = useState(years.find((year) => year.active)?.id ?? years[0]?.id ?? "");
  const [term, setTerm] = useState("1");
  const [file, setFile] = useState<File | null>(null);
  const [replace, setReplace] = useState(false);
  const [createMissingSubjects, setCreateMissingSubjects] = useState(false);
  const [students, setStudents] = useState<Record<number, string>>({});
  const [subjects, setSubjects] = useState<Record<number, string>>({});
  const [preview, setPreview] = useState<Preview | null>(null);
  const [revision, setRevision] = useState(0);
  const [shownRevision, setShownRevision] = useState(WAITING);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const current = revision === shownRevision;

  function change() {
    setRevision((n) => n + 1);
    setError("");
  }

  async function submit(approval?: string) {
    if (!file) return;
    setBusy(true);
    setError("");
    const body = new FormData();
    body.set("file", file);
    body.set("options", JSON.stringify({ academicYearId, term, students, subjects, createMissingSubjects, replace, approval }));
    const result = await send<Preview>("/api/org/students/period-courses", "POST", body);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      setShownRevision(WAITING);
      return;
    }
    setPreview(result.data);
    setShownRevision(revision);
    if (result.data.saved) router.refresh();
  }

  return (
    <div className="max-w-5xl space-y-4">
      <form className="card space-y-4 p-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <div className="flex flex-wrap items-center gap-3">
          <ExportButton label="Excel şablonunu indir" fileName="donemlik-dersler-sablonu"
            sheet={PERIOD_COURSE_SHEET} headers={Object.values(PERIOD_COURSE_HEADERS)} rows={[]} allowEmpty />
          <p className="text-sm text-lead">Her satıra bir öğrenci ve bir ders yazın.</p>
        </div>
        <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">Eğitim yılı
            <select className="input" value={academicYearId} onChange={(e) => { setYear(e.target.value); change(); }}>
              {years.map((year) => <option key={year.id} value={year.id}>{year.year}–{year.year + 1}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Kayıt dönemi
            <select className="input" value={term} onChange={(e) => { setTerm(e.target.value); change(); }}>
              {[1, 2, 3].map((value) => <option key={value} value={value}>{value}. dönem</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm">Excel dosyası
            <input required className="input max-w-full" type="file" accept=".xlsx" onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setStudents({});
              setSubjects({});
              setPreview(null);
              change();
            }} />
          </label>
          <button className="btn-primary" disabled={busy}>Önizle</button>
        </fieldset>
        <p className="text-sm text-lead">Öğrenci No veya Ad Soyad ile Ders Kodu ve Ders Adı yeterli. Kategori, Kredi, Oturum ve Ders Dönemi isteğe bağlı.</p>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={createMissingSubjects} disabled={busy} onChange={(e) => {
            setCreateMissingSubjects(e.target.checked);
            change();
          }} />
          Eksik dersleri katalogda oluştur
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={replace} disabled={busy} onChange={(e) => { setReplace(e.target.checked); change(); }} />
          Seçili dönemi bu dosyayla değiştir. Dosyada bulunmayan dönem dersleri kaldırma önizlemesine eklenir.
        </label>
      </form>

      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      {preview && (
        <>
          {(!preview.saved || !current) && (
            <fieldset disabled={busy} className="card space-y-3 p-4">
              <details open={!preview.approval}>
                <summary className="cursor-pointer font-semibold">Öğrenci ve ders eşleştirmeleri</summary>
                <div className="mt-3 grid items-start gap-4 md:grid-cols-2">
                  <div className="grid max-h-96 gap-2 overflow-auto">
                    {preview.studentMatches.map((row) => (
                      <label key={row.row} className="grid gap-1 text-sm">
                        {row.name}{row.no && (row.name ? ` · ${row.no}` : `No ${row.no}`)}{row.byName && " · ada göre öneri"}
                        <select className="input" value={students[row.row] ?? row.id} onChange={(e) => {
                          setStudents((old) => ({ ...old, [row.row]: e.target.value }));
                          change();
                        }}>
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
                        <select className="input" value={subjects[row.row] ?? row.id} onChange={(e) => {
                          const id = e.target.value;
                          setSubjects((old) => {
                            const next = { ...old };
                            if (id) next[row.row] = id;
                            else delete next[row.row];
                            return next;
                          });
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
              {!current && <button type="button" className="btn-secondary" onClick={() => void submit()}>Önizlemeyi yenile</button>}
            </fieldset>
          )}
          <section className="card space-y-3 p-4">
            <h2 className="font-semibold">{preview.saved && current ? "Aktarım tamamlandı" : "Aktarım özeti"}</h2>
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {(Object.keys(labels) as Action[]).map((action) => <li key={action}>{labels[action]} <strong>{preview.counts[action]}</strong></li>)}
            </ul>
            {preview.newSubjects.length > 0 && (
              <details>
                <summary className="cursor-pointer text-sm font-medium">
                  {preview.newSubjects.length} ders katalogda {preview.saved ? "oluşturuldu" : "oluşturulacak"}
                </summary>
                <ul className="mt-2 max-h-64 divide-y divide-rule overflow-auto text-sm">
                  {preview.newSubjects.map(({ code, name }) => <li className="py-1" key={code}>{code} · {name}</li>)}
                </ul>
              </details>
            )}
            {!!preview.issues.length && (
              <ul className="max-h-48 space-y-1 overflow-auto text-sm">
                {preview.issues.map((issue, i) => <li key={i} className={issue.blocking ? "text-red-700" : "text-amber-800"}>{issue.row}. satır · {issue.message}</li>)}
              </ul>
            )}
            <details open={preview.counts.remove > 0 && !preview.saved}>
              <summary className="cursor-pointer text-sm font-medium">Satırları göster</summary>
              <ul className="mt-2 max-h-64 divide-y divide-rule overflow-auto text-sm">
                {preview.changes.map((row, i) => <li className="py-1" key={i}>{labels[row.action]} · {row.student} · {row.code} {row.subject}{row.credit !== null && ` · ${row.credit} kredi`}</li>)}
              </ul>
            </details>
            {preview.saved && current ? <Link className="btn-secondary" href="/kurum/denemeler/yeni">Deneme hazırla</Link> :
              <button type="button" className="btn-primary" disabled={busy || !current || !preview.approval} onClick={() => {
                if (current && preview.approval) void submit(preview.approval);
              }}>Aktarımı onayla</button>}
          </section>
        </>
      )}
    </div>
  );
}
