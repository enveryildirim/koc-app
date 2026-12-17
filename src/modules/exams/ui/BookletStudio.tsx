"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { send } from "@/shared/ui/request";
import {
  ARABIC_SCALES,
  DENSITY_STYLES,
  FONT_SIZE_LABELS,
  type ArabicScale,
  type ExamPrintSettings,
  type FontSizeKey,
  type PrintDensity,
} from "../print-settings";
import type { BookletDocumentId } from "../booklet-print";
import BookletPrintButton from "./BookletPrintButton";
import PaginatedBooklet, { type BookletSection, type LayoutSummary } from "./PaginatedBooklet";
import type { CoverStudent } from "./BookletCover";

export type StudioDocument = {
  id: BookletDocumentId;
  label: string;
  printLabel: string;
  href: string;
  bulk: boolean;
};

export default function BookletStudio({
  examId,
  examHref,
  institutionName,
  examName,
  examDate,
  booklet,
  showBookletLetter,
  worksheet,
  cols,
  initialSettings,
  suggestedQuote,
  sections,
  qrUrl,
  student,
  documents,
  previewId,
  withTeacher,
  missing,
  hasClasses,
  extraSidebarTop,
  extraSidebarBottom,
  optikNode,
  keyNode,
  solNode,
}: {
  examId: string;
  examHref: string;
  institutionName?: string;
  examName: string;
  examDate: string;
  booklet: string;
  showBookletLetter: boolean;
  worksheet: boolean;
  cols: 1 | 2;
  initialSettings: ExamPrintSettings;
  suggestedQuote: string;
  sections: BookletSection[];
  qrUrl: string | null;
  student: CoverStudent | null;
  documents: StudioDocument[];
  previewId: BookletDocumentId;
  withTeacher: boolean;
  missing: number;
  hasClasses: boolean;
  extraSidebarTop: React.ReactNode;
  extraSidebarBottom: React.ReactNode;
  optikNode?: React.ReactNode;
  keyNode: React.ReactNode;
  solNode?: React.ReactNode;
}) {
  const [settings, setSettings] = useState<ExamPrintSettings>(initialSettings);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [layout, setLayout] = useState<LayoutSummary | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(saveTimer.current), []);

  const updateSettings = useCallback(
    (patch: Partial<ExamPrintSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        clearTimeout(saveTimer.current);
        setSaveState("saving");
        saveTimer.current = setTimeout(async () => {
          const res = await send(`/api/org/exams/${examId}/print-settings`, "PUT", next);
          setSaveState(res.ok ? "saved" : "error");
        }, 450);
        return next;
      });
    },
    [examId],
  );

  const handleFit = useCallback(() => {
    if (settings.density === "normal") {
      updateSettings({ density: "compact" });
    } else if (settings.density === "compact") {
      updateSettings({ density: "tight" });
    } else if (settings.fontSize === "xlarge") {
      updateSettings({ fontSize: "large" });
    } else if (settings.fontSize === "large") {
      updateSettings({ fontSize: "normal" });
    }
  }, [settings.density, settings.fontSize, updateSettings]);

  const canFitMore =
    settings.density !== "tight" || settings.fontSize !== "normal";

  const previewDoc = documents.find((d) => d.id === previewId) ?? documents[0];
  const visibility = (docId: BookletDocumentId) => (previewId === docId ? "" : "hidden");
  const choice = (active: boolean) =>
    `rounded-md px-2 py-1.5 text-center text-[12px] transition-colors ${
      active
        ? "bg-brand-50 font-semibold text-brand-700 ring-1 ring-inset ring-brand-300"
        : "text-lead ring-1 ring-inset ring-rule hover:text-graphite"
    }`;

  const isBookletView = previewId === "kitapcik" || previewId === "ogretmen";

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_18rem] print:block">
      <aside className="no-print rounded-lg border border-rule bg-surface px-4 py-3 xl:sticky xl:top-4 xl:col-start-2 xl:row-start-1">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Baskı ayarları</h2>
          {saveState === "saving" && <span className="text-[11px] text-lead">Kaydediliyor…</span>}
          {saveState === "saved" && <span className="text-[11px] text-emerald-700">Kaydedildi</span>}
          {saveState === "error" && <span className="text-[11px] text-red-700">Kaydedilemedi</span>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
          {extraSidebarTop}

          <fieldset className="min-w-0 border-t border-rule pt-3">
            <legend className="label">Yazı boyutu</legend>
            <div className="grid grid-cols-3 gap-1">
              {(["normal", "large", "xlarge"] as FontSizeKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => updateSettings({ fontSize: key })}
                  aria-pressed={settings.fontSize === key}
                  className={choice(settings.fontSize === key)}
                >
                  {FONT_SIZE_LABELS[key]}
                </button>
              ))}
            </div>

            <label className="mt-2.5 block text-xs text-lead">Arapça / Osmanlıca boyutu</label>
            <div className="mt-1 grid grid-cols-4 gap-1">
              {ARABIC_SCALES.map((scale: ArabicScale) => (
                <button
                  key={scale}
                  type="button"
                  onClick={() => updateSettings({ arabicScale: scale })}
                  aria-pressed={settings.arabicScale === scale}
                  className={choice(settings.arabicScale === scale)}
                >
                  {String(scale).replace(".", ",")}×
                </button>
              ))}
            </div>

            <label className="mt-2.5 block text-xs text-lead">Soru aralığı</label>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {(["normal", "compact", "tight"] as PrintDensity[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => updateSettings({ density: d })}
                  aria-pressed={settings.density === d}
                  className={choice(settings.density === d)}
                >
                  {DENSITY_STYLES[d].label}
                </button>
              ))}
            </div>

            {sections.length > 1 && (
              <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-[13px]">
                <input
                  type="checkbox"
                  checked={settings.sectionBreaks}
                  onChange={(e) => updateSettings({ sectionBreaks: e.target.checked })}
                />
                Bölümler yeni sayfadan başlasın
              </label>
            )}
          </fieldset>

          <fieldset className="min-w-0 border-t border-rule pt-3">
            <legend className="label">Kapak sayfası</legend>
            <label className="flex cursor-pointer items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={settings.cover}
                onChange={(e) => updateSettings({ cover: e.target.checked })}
              />
              Kapak sayfası ekle
            </label>
            {settings.cover && (
              <div className="mt-2 space-y-2">
                <label className="block">
                  <span className="text-xs text-lead">Adayların dikkatine (her satır bir madde)</span>
                  <textarea
                    rows={4}
                    maxLength={1500}
                    value={settings.coverNotes}
                    onChange={(e) => updateSettings({ coverNotes: e.target.value })}
                    className="input mt-1 w-full text-xs leading-relaxed"
                  />
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    checked={settings.coverSignature}
                    onChange={(e) => updateSettings({ coverSignature: e.target.checked })}
                  />
                  Öğrenci imza kutusu
                </label>
              </div>
            )}
          </fieldset>

          <fieldset className="min-w-0 border-t border-rule pt-3">
            <legend className="label">Söz</legend>
            <p className="mb-1 text-[11px] text-lead">
              {settings.cover ? "Kapak sayfasının en üstünde yer alır." : "Sınav başlığının hemen altında yer alır."}
            </p>
            <textarea
              rows={2}
              maxLength={300}
              placeholder="İsteğe bağlı söz veya başarı dileği…"
              value={settings.quote}
              onChange={(e) => updateSettings({ quote: e.target.value })}
              className="input w-full text-xs leading-relaxed"
            />
            {!settings.quote.trim() && suggestedQuote && (
              <button
                type="button"
                onClick={() => updateSettings({ quote: suggestedQuote })}
                className="mt-1 text-left text-[11px] text-brand-700 hover:underline"
              >
                Son kullanılan sözü getir
              </button>
            )}
          </fieldset>

          {extraSidebarBottom}

          {!worksheet && !student && hasClasses && (
            <div className="border-t border-rule pt-3">
              <Link
                href={`/kurum/denemeler/${examId}/kitapcik/sinif`}
                className="btn-secondary block w-full text-center text-[13px]"
              >
                Sınıf için kişiye özel yazdır
              </Link>
              <p className="mt-1 text-[11px] text-lead">
                Her öğrenciye adı basılı kapak, A/B kitapçık ve kişisel optik form.
              </p>
            </div>
          )}
        </div>
      </aside>

      <section className="min-w-0 xl:col-start-1 xl:row-start-1 print:block" aria-label="Baskı önizlemesi">
        <div className="no-print mb-2 flex flex-wrap items-center justify-between gap-2">
          <nav className="flex flex-wrap gap-1" aria-label="Önizleme belgesi">
            {documents.map(({ id, label, href }) => (
              <Link
                key={id}
                href={href}
                scroll={false}
                aria-current={previewId === id ? "page" : undefined}
                className={`rounded px-2 py-1.5 text-[13px] ${
                  previewId === id ? "bg-mist font-semibold text-graphite" : "text-lead hover:bg-paper hover:text-graphite"
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            {isBookletView && layout && (
              <span className="rounded bg-paper px-2 py-1 text-xs text-lead tabular-nums">
                {settings.cover ? `Kapak + ${layout.questionPages} sayfa` : `${layout.questionPages} sayfa`}
              </span>
            )}
            {previewId === "cevap" && (
              <Link href={`${examHref}?tab=key`} className="text-xs text-brand-700 hover:underline">
                Cevap anahtarını düzenle
              </Link>
            )}
            <BookletPrintButton label={previewDoc.printLabel} documentId={previewDoc.id} />
          </div>
        </div>

        {missing > 0 && (
          <p className="no-print mb-2 rounded bg-amber-50 px-3 py-1.5 text-sm text-amber-800">
            {missing} soru havuzdan silinmiş; yerlerinde boşluk var.
          </p>
        )}

        {isBookletView && layout?.suggestFit && (
          <div className="no-print mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
            <span>
              Son sayfada yalnızca <b>{layout.orphanQuestionCount} soru</b> var.
            </span>
            {canFitMore && (
              <button type="button" onClick={handleFit} className="btn-secondary py-1 text-xs">
                Sığdır
              </button>
            )}
          </div>
        )}

        <div className="booklet-stage overflow-x-auto rounded-lg bg-paper px-3 py-3 print:contents">
          {/* Öğrenci kitapçığı */}
          <div
            className={`booklet-document-wrap ${visibility("kitapcik")}`}
            data-booklet-document="kitapcik"
            data-bulk-print="true"
          >
            <PaginatedBooklet
              institutionName={institutionName}
              examName={examName}
              examDate={examDate}
              booklet={booklet}
              showBookletLetter={showBookletLetter}
              worksheet={worksheet}
              sections={sections}
              cols={cols}
              settings={settings}
              qrUrl={qrUrl}
              student={student}
              onLayoutChange={previewId === "kitapcik" ? setLayout : undefined}
            />
          </div>

          {/* Öğretmen nüshası */}
          <div
            className={`booklet-document-wrap ${visibility("ogretmen")}`}
            data-booklet-document="ogretmen"
            data-bulk-print={withTeacher ? "true" : "false"}
          >
            <PaginatedBooklet
              institutionName={institutionName}
              examName={examName}
              examDate={examDate}
              booklet={booklet}
              showBookletLetter={showBookletLetter}
              worksheet={worksheet}
              sections={sections}
              cols={cols}
              settings={settings}
              qrUrl={qrUrl}
              student={student}
              teacherCopy
              onLayoutChange={previewId === "ogretmen" ? setLayout : undefined}
            />
          </div>

          {optikNode}
          {keyNode}
          {solNode}
        </div>
      </section>
    </div>
  );
}
