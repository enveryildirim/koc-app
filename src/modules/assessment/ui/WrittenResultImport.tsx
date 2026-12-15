"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import ExportButton from "@/shared/ui/ExportButton";
import { send } from "@/shared/ui/request";
import { ymd } from "@/shared/date";
import type { importWrittenResults } from "../internal/written-import";
import { WRITTEN_IMPORT_HEADERS, WRITTEN_IMPORT_SHEET } from "../written-import";

type Preview = Awaited<ReturnType<typeof importWrittenResults>>;

/**
 * Yazılı sonuçlarını Excel'den aktarma: şablon (grubun öğrencileri) → önizleme → onay. Onayda seçili derste yeni bir
 * yazılı değerlendirme açılır; puanlar en yüksek puana göre yüzdeye çevrilir.
 */
export default function WrittenResultImport({ courseId, courseLabel, templateRows, fileName }: {
  courseId: string; courseLabel: string; templateRows: (string | number)[][]; fileName: string;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [date, setDate] = useState(ymd());
  const [title, setTitle] = useState("");
  const [maxScore, setMaxScore] = useState(100);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const reset = () => { setPreview(null); setError(""); };

  async function submit(approval?: string) {
    if (!file) return;
    setBusy(true);
    setError("");
    const body = new FormData();
    body.set("file", file);
    body.set("options", JSON.stringify({ courseId, date, title, maxScore, approval }));
    const result = await send<Preview>("/api/org/written-results", "POST", body);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      setPreview(null);
      return;
    }
    setPreview(result.data);
    if (result.data.saved) router.refresh();
  }

  const fmt = (n: number | null) => (n === null ? "Gelmedi" : n.toLocaleString("tr-TR"));
  return (
    <div className="max-w-4xl space-y-4">
      <form className="card space-y-4 p-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="flex flex-wrap items-center gap-3">
          <ExportButton label="Excel şablonunu indir" fileName={fileName} sheet={WRITTEN_IMPORT_SHEET}
            headers={Object.values(WRITTEN_IMPORT_HEADERS)} rows={templateRows} allowEmpty />
          <p className="text-sm text-lead">Şablonda {courseLabel} öğrencileri var; yalnızca Puan sütununu doldurun.</p>
        </div>
        <fieldset disabled={busy} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="label">Başlık
            <input className="input mt-1" value={title} maxLength={80} required placeholder="Ör. Türkiye geneli tahriri" onChange={(e) => { setTitle(e.target.value); reset(); }} />
          </label>
          <label className="label">İmtihan tarihi
            <input className="input mt-1" type="date" value={date} required onChange={(e) => { setDate(e.target.value); reset(); }} />
          </label>
          <label className="label">En yüksek puan
            <input className="input mt-1" type="number" min={1} max={1000} value={maxScore} required onChange={(e) => { setMaxScore(Number(e.target.value)); reset(); }} />
          </label>
          <label className="label sm:col-span-2">Excel dosyası
            <input required className="input mt-1 max-w-full" type="file" accept=".xlsx" onChange={(e) => { setFile(e.target.files?.[0] ?? null); reset(); }} />
          </label>
          <div className="flex items-end"><button className="btn-primary">Önizle</button></div>
        </fieldset>
        <p className="text-sm text-lead">Gelmeyen öğrenci için “G” yazın. Puanı boş satırlar ve grupta olmayan numaralar atlanır.</p>
      </form>

      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      {preview && (
        <section className="card space-y-3 p-4">
          <h2 className="font-semibold">{preview.saved ? "Aktarım tamamlandı" : "Aktarım özeti"}</h2>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <li>Puanı girilen <strong>{preview.counts.scored}</strong></li>
            <li>Gelmedi <strong>{preview.counts.absent}</strong></li>
            <li>Puanı boş <strong>{preview.skipped}</strong></li>
          </ul>
          {!!preview.issues.length && (
            <ul className="max-h-48 space-y-1 overflow-auto text-sm">
              {preview.issues.map((issue, i) => (
                <li key={i} className={issue.blocking ? "text-red-700" : "text-amber-800"}>{issue.row ? `${issue.row}. satır · ` : ""}{issue.message}</li>
              ))}
            </ul>
          )}
          {!!preview.rows.length && (
            <details>
              <summary className="cursor-pointer text-sm font-medium">Satırları göster</summary>
              <ul className="mt-2 max-h-64 divide-y divide-rule overflow-auto text-sm">
                {preview.rows.map((r) => <li className="py-1" key={r.row}>{r.student} · {fmt(r.score)}</li>)}
              </ul>
            </details>
          )}
          {preview.saved && preview.assessmentId ? (
            <Link className="btn-secondary" href={`/kurum/degerlendirme/${preview.assessmentId}`}>Yazılıyı aç</Link>
          ) : (
            <button type="button" className="btn-primary" disabled={busy || !preview.approval} onClick={() => { if (preview.approval) void submit(preview.approval); }}>
              Aktarımı onayla
            </button>
          )}
        </section>
      )}
    </div>
  );
}
