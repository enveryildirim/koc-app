"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import ExportButton from "@/shared/ui/ExportButton";
import { send } from "@/shared/ui/request";
import type { importOfficialResults } from "../internal/official-results";
import { formatOfficialScore, OFFICIAL_RESULT_HEADERS, OFFICIAL_RESULT_SHEET } from "../official-results";

type Preview = Awaited<ReturnType<typeof importOfficialResults>>;
type Action = keyof Preview["counts"];
const labels: Record<Action, string> = { add: "Eklenecek", update: "Güncellenecek", same: "Aynı" };

/** Seçili kayıt döneminin resmî sınav sonuçlarını Excel'den aktarır: önizle, sonra onayla. */
export default function OfficialResultImport({ academicYearId, term, templateRows, fileName, doneHref }: {
  academicYearId: string; term: number; templateRows: (string | number)[][]; fileName: string; doneHref: string;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(approval?: string) {
    if (!file) return;
    setBusy(true);
    setError("");
    const body = new FormData();
    body.set("file", file);
    body.set("options", JSON.stringify({ academicYearId, term, approval }));
    const result = await send<Preview>("/api/org/official-results", "POST", body);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      setPreview(null);
      return;
    }
    setPreview(result.data);
    if (result.data.saved) router.refresh();
  }

  return (
    <div className="max-w-4xl space-y-4">
      <form className="card space-y-4 p-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <div className="flex flex-wrap items-center gap-3">
          <ExportButton label="Excel şablonunu indir" fileName={fileName} sheet={OFFICIAL_RESULT_SHEET}
            headers={Object.values(OFFICIAL_RESULT_HEADERS)} rows={templateRows} allowEmpty />
          <p className="text-sm text-lead">Şablonda bu dönemin bütün öğrenci–dersleri var; yalnızca Puan sütununu doldurun.</p>
        </div>
        <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
          <label className="grid min-w-0 gap-1 text-sm">Excel dosyası
            <input required className="input max-w-full" type="file" accept=".xlsx" onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setPreview(null);
              setError("");
            }} />
          </label>
          <button className="btn-primary">Önizle</button>
        </fieldset>
        <p className="text-sm text-lead">Puan 0–100 arasında yazılır; sınava girmeyen öğrenci için “G” yazın. Puanı boş satırlar atlanır, var olan sonuç değişmez.</p>
      </form>

      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      {preview && (
        <section className="card space-y-3 p-4">
          <h2 className="font-semibold">{preview.saved ? "Aktarım tamamlandı" : "Aktarım özeti"}</h2>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {(Object.keys(labels) as Action[]).map((action) => <li key={action}>{labels[action]} <strong>{preview.counts[action]}</strong></li>)}
            <li>Puanı boş <strong>{preview.skipped}</strong></li>
          </ul>
          {!!preview.issues.length && (
            <ul className="max-h-48 space-y-1 overflow-auto text-sm">
              {preview.issues.map((issue, i) => <li key={i} className={issue.blocking ? "text-red-700" : "text-amber-800"}>{issue.row}. satır · {issue.message}</li>)}
            </ul>
          )}
          {!!preview.changes.length && (
            <details>
              <summary className="cursor-pointer text-sm font-medium">Satırları göster</summary>
              <ul className="mt-2 max-h-64 divide-y divide-rule overflow-auto text-sm">
                {preview.changes.map((row) => (
                  <li className="py-1" key={row.row}>
                    {labels[row.action]} · {row.student} · {row.code} {row.subject} · {row.action === "update" && `${formatOfficialScore(row.before)} → `}{formatOfficialScore(row.after)}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {preview.saved ? <Link className="btn-secondary" href={doneHref}>Karşılaştırmayı gör</Link> :
            <button type="button" className="btn-primary" disabled={busy || !preview.approval} onClick={() => {
              if (preview.approval) void submit(preview.approval);
            }}>Aktarımı onayla</button>}
        </section>
      )}
    </div>
  );
}
