"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import ExportButton from "@/shared/ui/ExportButton";
import { send } from "@/shared/ui/request";
import type { importSchoolRecords } from "../../internal/school-records";
import { SCHOOL_ABSENCE_HEADERS, SCHOOL_ABSENCE_SHEET, SCHOOL_GRADE_HEADERS, SCHOOL_GRADE_SHEET } from "../../school-records";

type Preview = Awaited<ReturnType<typeof importSchoolRecords>>;
type Kind = "grades" | "absences";

const ACTIONS = { add: "yeni", update: "değişecek", same: "aynı" } as const;

/**
 * Okul notlarını ya da okul devamsızlığını Excel'den aktarma: şablon (grubun öğrencileri, girilmiş değerlerle) →
 * önizleme → onay. Notlarda boş hücre var olan notu değiştirmez.
 */
export default function SchoolRecordImport({ kind, classroomId, termId, label, templateRows, fileName }: {
  kind: Kind; classroomId: string; termId: string; label: string; templateRows: (string | number)[][]; fileName: string;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const grades = kind === "grades";

  async function submit(approval?: string) {
    if (!file) return;
    setBusy(true);
    setError("");
    const body = new FormData();
    body.set("file", file);
    body.set("options", JSON.stringify({ kind, classroomId, termId, approval }));
    const result = await send<Preview>("/api/org/school-records", "POST", body);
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
      <form className="card space-y-4 p-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="flex flex-wrap items-center gap-3">
          <ExportButton
            label="Excel şablonunu indir"
            fileName={fileName}
            sheet={grades ? SCHOOL_GRADE_SHEET : SCHOOL_ABSENCE_SHEET}
            headers={Object.values(grades ? SCHOOL_GRADE_HEADERS : SCHOOL_ABSENCE_HEADERS)}
            rows={templateRows}
            allowEmpty
          />
          <p className="text-sm text-lead">{label}</p>
        </div>
        <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
          <label className="label grow">Excel dosyası
            <input required className="input mt-1 max-w-full" type="file" accept=".xlsx" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); setError(""); }} />
          </label>
          <button className="btn-primary">Önizle</button>
        </fieldset>
        <p className="text-sm text-lead">
          {grades
            ? "Notlar 0–100 arasında olmalı. Boş hücre var olan notu değiştirmez; grupta olmayan öğrenci ve ders satırları atlanır."
            : "Gün sayısı tam ya da yarım olabilir (ör. 2,5). Grupta olmayan öğrenci satırları atlanır."}
        </p>
      </form>

      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      {preview && (
        <section className="card space-y-3 p-4">
          <h2 className="font-semibold">{preview.saved ? "Aktarım tamamlandı" : "Aktarım özeti"}</h2>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <li>Yeni <strong>{preview.counts.add}</strong></li>
            <li>Değişecek <strong>{preview.counts.update}</strong></li>
            <li>Aynı <strong>{preview.counts.same}</strong></li>
            <li>Boş satır <strong>{preview.skipped}</strong></li>
          </ul>
          {!!preview.issues.length && (
            <ul className="max-h-48 space-y-1 overflow-auto text-sm">
              {preview.issues.map((issue, i) => (
                <li key={i} className={issue.blocking ? "text-red-700" : "text-amber-800"}>{issue.row}. satır · {issue.message}</li>
              ))}
            </ul>
          )}
          {!!preview.changes.length && (
            <details>
              <summary className="cursor-pointer text-sm font-medium">Satırları göster</summary>
              <ul className="mt-2 max-h-64 divide-y divide-rule overflow-auto text-sm">
                {preview.changes.map((c) => (
                  <li className="py-1" key={c.row}>{c.row}. satır · {c.student}{c.subject && ` · ${c.subject}`} · <span className="text-lead">{ACTIONS[c.action]}</span></li>
                ))}
              </ul>
            </details>
          )}
          {!preview.saved && (
            <button type="button" className="btn-primary" disabled={busy || !preview.approval} onClick={() => { if (preview.approval) void submit(preview.approval); }}>
              Aktarımı onayla
            </button>
          )}
        </section>
      )}
    </div>
  );
}
