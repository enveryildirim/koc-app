"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ImageLike } from "@/shared/omr/scan";
import { send } from "@/shared/ui/request";
import { type AssessmentScanPage } from "../scan-layout";
import type { ReadAssessmentRow, ScanPoint } from "../scan-image";
import type { ReadScore } from "../scan-score";

type Criterion = { name: string; max: number };
type ReviewRow = ReadAssessmentRow & { selected: boolean };
type LegacyPhoto = { image: ImageLike; url: string };

const scoreIssues: Record<NonNullable<ReadScore["issue"]>, string> = {
  faint: "Silik iz",
  shape: "Rakam okunamadı",
  confidence: "Rakam belirsiz",
  position: "Hane konumu belirsiz",
  range: "Üst sınırı aşıyor",
};

function complete(row: ReadAssessmentRow, criteria: Criterion[]) {
  return row.absent || row.scores.every(({ value }, i) => /^\d+$/.test(value) && Number(value) <= criteria[i].max);
}

function fromScan(row: ReadAssessmentRow, criteria: Criterion[]): ReviewRow {
  return { ...row, selected: !row.student.saved && !row.legacy && !row.attendanceReview && complete(row, criteria) && row.scores.every((cell) => !cell.issue) };
}

export default function AssessmentScan({ assessmentId, criteria, pages, formHref, resultHref }: {
  assessmentId: string;
  criteria: Criterion[];
  pages: AssessmentScanPage[];
  formHref: string;
  resultHref: string;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [legacy, setLegacy] = useState<LegacyPhoto | null>(null);
  const [corners, setCorners] = useState<ScanPoint[]>([]);
  const [first, setFirst] = useState(0);
  const [phase, setPhase] = useState<"reading" | "saving" | "">("");
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [showSources, setShowSources] = useState(false);
  const [pendingOnly, setPendingOnly] = useState(false);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const students = pages.flatMap((page) => page.students);
  const selected = rows.filter((row) => row.selected && !row.student.saved && complete(row, criteria));
  const pending = rows.filter((row) => !row.selected && !row.student.saved);
  const visibleRows = pendingOnly ? pending : rows;

  useEffect(() => () => { if (legacy) URL.revokeObjectURL(legacy.url); }, [legacy]);
  useEffect(() => { if (error) errorMessage.current?.focus(); }, [error]);

  function accept(read: ReadAssessmentRow[]) {
    setRows((current) => {
      const updated = new Map(current.map((row) => [row.student.id, row]));
      for (const row of read) {
        if (!updated.get(row.student.id)?.student.saved) updated.set(row.student.id, fromScan(row, criteria));
      }
      return [...updated.values()];
    });
    setSavedCount(null);
  }

  async function choosePhoto(file?: File) {
    if (!file) return;
    setError("");
    setResult("");
    setPhase("reading");
    setLegacy(null);
    setCorners([]);
    setFirst(0);
    const url = URL.createObjectURL(file);
    let keep = false;
    try {
      const { openScanPhoto, readMarkedAssessment } = await import("../scan-image");
      const photo = await openScanPhoto(url);
      const read = await readMarkedAssessment(photo, pages, criteria);
      if (read) {
        accept(read.rows);
        setResult(`${read.page}. sayfa okundu.`);
      } else {
        setLegacy({ image: photo, url });
        keep = true;
      }
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Fotoğraf açılamadı. JPG veya PNG fotoğrafla tekrar deneyin.");
    } finally {
      if (!keep) URL.revokeObjectURL(url);
      setPhase("");
    }
  }

  async function readLegacy() {
    if (!legacy || corners.length !== 4) return;
    setError("");
    setPhase("reading");
    try {
      const { readLegacyAssessment } = await import("../scan-image");
      accept(await readLegacyAssessment(legacy.image, corners, criteria, students, first));
      setLegacy(null);
      setResult("Öğrencileri ve puanları kâğıttaki satırlarla karşılaştırın. “G” yazan satırlarda Gelmedi’yi işaretleyin.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Tablo okunamadı.");
    } finally {
      setPhase("");
    }
  }

  function update(id: string, edit: (row: ReviewRow) => ReviewRow) {
    setRows((before) => before.map((row) => row.student.id === id ? edit(row) : row));
  }

  async function save() {
    if (!selected.length || phase) return;
    setError("");
    setResult("");
    setPhase("saving");
    try {
      const response = await send<{ saved: number; unchanged: number }>(`/api/org/assessments/${assessmentId}/scores/import`, "POST", {
        rows: selected.map(({ student, scores, absent }) => ({ studentId: student.id, scores: absent ? [] : scores.map((cell) => Number(cell.value)), absent })),
      });
      if (!response.ok) return setError(response.error);
      const ids = new Set(selected.map((row) => row.student.id));
      setRows((before) => before.map((row) => ids.has(row.student.id) ? { ...row, selected: false, student: { ...row.student, saved: true } } : row));
      setSavedCount(response.data.saved);
      router.refresh();
    } finally {
      setPhase("");
    }
  }

  return (
    <div className="space-y-4">
      <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="assessment-photo">
        <h2 id="assessment-photo" className="text-lg font-semibold">Doldurulan cetveli yükle</h2>
        <p className="max-w-[59ch] text-sm text-lead">Sayfayı düz bir zemine koyun ve dört köşesi görünür şekilde çekin. Fotoğraf tarayıcıda işlenir.</p>
        <div className="flex flex-wrap gap-2">
          <label className="btn-primary cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
            Fotoğraf çek
            <input className="sr-only" type="file" accept="image/*" capture="environment" disabled={!!phase} onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              void choosePhoto(file);
            }} />
          </label>
          <label className="btn-secondary cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
            Fotoğraf seç
            <input className="sr-only" type="file" accept="image/*" disabled={!!phase} onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              void choosePhoto(file);
            }} />
          </label>
          <Link href={formHref} target="_blank" className="btn-secondary">Okutulabilir cetvel</Link>
        </div>
        {phase === "reading" && <p role="status" className="text-sm text-lead">Fotoğraf okunuyor…</p>}
      </section>

      {legacy && <section className="card space-y-3 p-4" aria-labelledby="assessment-legacy">
        <h2 id="assessment-legacy" className="text-lg font-semibold">İşaretsiz cetveli hizala</h2>
        <p className="text-sm text-lead">Eski cetvellerde başlık dâhil tablonun dört dış köşesine sol üstten başlayarak saat yönünde dokunun.</p>
        <button type="button" aria-label="Fotoğrafta tablonun köşelerini seç" disabled={!!phase || corners.length === 4}
          className="relative block w-full max-w-2xl cursor-crosshair overflow-hidden rounded border border-rule"
          onClick={(event) => {
            if (!event.detail) return;
            const box = event.currentTarget.getBoundingClientRect();
            const point: ScanPoint = [(event.clientX - box.left) * legacy.image.width / box.width, (event.clientY - box.top) * legacy.image.height / box.height];
            setCorners((previous) => [...previous, point]);
          }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={legacy.url} className="block h-auto w-full" alt="Hizalanacak cetvel" />
          {corners.map(([x, y], i) => <span key={i} aria-hidden="true" className="absolute grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-graphite text-xs text-surface ring-2 ring-surface"
            style={{ left: `${x * 100 / legacy.image.width}%`, top: `${y * 100 / legacy.image.height}%` }}>{i + 1}</span>)}
        </button>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm font-medium">Sayfadaki ilk öğrenci
            <select className="input mt-1" value={first} disabled={!!phase} onChange={(event) => setFirst(Number(event.target.value))}>
              {students.map((student, i) => <option key={student.id} value={i}>{student.no} · {student.name}</option>)}
            </select>
          </label>
          <button type="button" className="btn-secondary" disabled={!corners.length || !!phase} onClick={() => setCorners([])}>Köşeleri sıfırla</button>
          <button type="button" className="btn-primary" disabled={corners.length !== 4 || !!phase} onClick={readLegacy}>Tabloyu oku</button>
        </div>
      </section>}

      {error && <p ref={errorMessage} role="alert" tabIndex={-1} className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {result && <p role="status" className="text-sm text-lead">{result}</p>}

      {rows.length > 0 && <section aria-labelledby="assessment-review" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="assessment-review" className="text-lg font-semibold">Puanları kontrol et</h2>
            <p className="text-sm text-lead">Belirsiz kutuları fotoğrafla karşılaştırın. Boş kutuya puan vermek için değeri girin.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" aria-pressed={pendingOnly} className={pendingOnly ? "btn-primary" : "btn-secondary"} onClick={() => setPendingOnly(!pendingOnly)}>
              Seçilmemiş satırlar <span className="num">{pending.length}</span>
            </button>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={showSources} onChange={(event) => setShowSources(event.target.checked)} /> Fotoğraftaki satırları göster
            </label>
          </div>
        </div>
        {!visibleRows.length && <p role="status" className="text-sm text-lead">Seçilmemiş satır kalmadı.</p>}
        {visibleRows.map((row) => {
          const valid = complete(row, criteria);
          const hasIssue = row.attendanceReview || (!row.absent && row.scores.some((cell) => cell.issue));
          return (
            <article key={row.student.id} className="card space-y-2.5 p-3.5" aria-label={row.student.name}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold"><span className="num mr-2 text-sm font-normal text-lead">{row.student.no}</span>{row.student.name}</span>
                {row.student.saved ? <span className="text-sm text-lead">Puan kayıtlı</span> : (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={row.selected} disabled={!valid || !!phase} onChange={(event) => {
                      const selected = event.target.checked;
                      update(row.student.id, (current) => ({ ...current, selected }));
                    }} /> {valid ? hasIssue ? "Kontrol ettim, kaydet" : "Kaydet" : "Puan eksik veya geçersiz"}
                  </label>
                )}
              </div>
              <details open={showSources || (!row.student.saved && !row.selected && (row.legacy || hasIssue || !valid))} className="text-sm text-lead">
                <summary className="cursor-pointer">Fotoğraftaki satır</summary>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={row.source} alt="Belgedeki öğrenci ve puan kutuları" className="mt-1 max-w-full rounded border border-rule" />
              </details>
              <fieldset disabled={row.student.saved || !!phase} className="space-y-2.5">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={row.absent} onChange={(event) => {
                    const absent = event.target.checked;
                    update(row.student.id, (current) => ({ ...current, absent, attendanceReview: false, selected: false }));
                  }} /> Gelmedi
                </label>
                {row.attendanceReview && <p className="text-sm text-amber-800 dark:text-amber-300">Gelmedi işaretini fotoğraftan doğrulayın.</p>}
                {!row.absent && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                  {criteria.map((criterion, i) => {
                    const { value, issue } = row.scores[i];
                    const invalid = value !== "" && Number(value) > criterion.max;
                    const reason = invalid ? scoreIssues.range : issue ? scoreIssues[issue] : undefined;
                    const reasonId = `${row.student.id}-scan-score-${i}`;
                    return <label key={i} className="text-sm">
                      <span className="block leading-tight">{criterion.name} <span className="text-lead">/ {criterion.max}</span></span>
                      <input inputMode="numeric" value={value} placeholder={issue ? "Puan girin" : "Boş"} aria-invalid={invalid}
                        aria-describedby={reason ? reasonId : undefined}
                        className={`input num mt-1 ${reason ? "border-amber-200 bg-amber-50" : ""}`}
                        onChange={(event) => {
                          const value = event.target.value.replace(/\D/g, "").slice(0, String(criterion.max).length);
                          update(row.student.id, (current) => ({ ...current, selected: false, scores: current.scores.map((cell, j) => j === i ? { value } : cell) }));
                        }} />
                      {reason && <span id={reasonId} className="mt-1 block text-xs text-amber-800 dark:text-amber-300">{reason}</span>}
                    </label>;
                  })}
                </div>}
              </fieldset>
            </article>
          );
        })}
        <div className="sticky bottom-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rule bg-surface p-3 shadow-sm">
          {savedCount !== null && selected.length === 0 ? <>
            <span role="status" className="text-sm text-emerald-700">{savedCount ? `${savedCount} öğrencinin puanı kaydedildi.` : "Seçilen puanlar zaten kayıtlı."}</span>
            <Link href={resultHref} className="btn-secondary">Sonuçlara dön</Link>
          </> : <>
            <span className="text-sm text-lead">{selected.length} satır seçildi</span>
            <button type="button" className="btn-primary" disabled={!selected.length || !!phase} onClick={save}>{phase === "saving" ? "Kaydediliyor…" : "Seçilen puanları kaydet"}</button>
          </>}
        </div>
      </section>}
    </div>
  );
}
