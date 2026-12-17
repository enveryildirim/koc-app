"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import QuestionView, { Emphasis } from "@/modules/question-bank/ui/QuestionView";
import type { QuestionContent } from "@/modules/question-bank/written";
import QrCode from "@/shared/ui/QrCode";
import { paginateBooklet, type LayoutItem, type PaginateResult } from "../booklet-layout";
import { DENSITY_STYLES, FONT_SIZE_PX, type ExamPrintSettings } from "../print-settings";
import BookletCover, { type CoverSectionSummary, type CoverStudent } from "./BookletCover";

export type BookletQuestion = {
  id: string;
  widthMm: number | null;
  type: string;
  content: QuestionContent | null;
  hasImage: boolean;
  answer: string;
  /** Kitapçık anahtarından çözülmüş doğru cevap (öğretmen nüshasında kullanılır) */
  resolvedAnswer: string;
};

export type BookletSection = {
  name: string;
  questions: (BookletQuestion | null)[];
};

type FlatBlock =
  | { id: string; kind: "section"; sectionIndex: number; name: string; count: number }
  | { id: string; kind: "question"; sectionIndex: number; no: number; question: BookletQuestion | null };

export type LayoutSummary = {
  /** Kapak hariç soru sayfaları sayısı */
  questionPages: number;
  /** Kapak dahil toplam sayfa sayısı */
  totalPages: number;
  orphanQuestionCount: number;
  suggestFit: boolean;
};

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export default function PaginatedBooklet({
  institutionName,
  examName,
  examDate,
  booklet,
  showBookletLetter,
  worksheet,
  sections,
  cols,
  settings,
  qrUrl,
  student,
  teacherCopy = false,
  onLayoutChange,
  imageUrlFor,
  /** Çift taraflı toplu baskıda tek sayılı sayfadan sonra boş sayfa ekleyerek sonraki öğrencinin yeni kâğıttan başlamasını sağlar */
  padToEvenPages = false,
}: {
  institutionName?: string;
  examName: string;
  examDate: string | Date;
  booklet: string;
  showBookletLetter: boolean;
  worksheet: boolean;
  sections: BookletSection[];
  cols: 1 | 2;
  settings: ExamPrintSettings;
  qrUrl?: string | null;
  student?: CoverStudent | null;
  teacherCopy?: boolean;
  onLayoutChange?: (summary: LayoutSummary) => void;
  imageUrlFor?: (questionId: string) => string;
  padToEvenPages?: boolean;
}) {
  const measureRef = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<PaginateResult | null>(null);

  const fontSizePx = FONT_SIZE_PX[settings.fontSize];
  const density = DENSITY_STYLES[settings.density];
  const showHeaderQuote = !settings.cover && !!settings.quote.trim();

  const { flatBlocks, blockMap, coverSections } = useMemo(() => {
    const blocks: FlatBlock[] = [];
    const map = new Map<string, FlatBlock>();
    const summaries: CoverSectionSummary[] = [];
    let no = 0;
    sections.forEach((sec, si) => {
      const startNo = no + 1;
      const secBlock: FlatBlock = { id: `s-${si}`, kind: "section", sectionIndex: si, name: sec.name, count: sec.questions.length };
      blocks.push(secBlock);
      map.set(secBlock.id, secBlock);
      sec.questions.forEach((q) => {
        no++;
        const qBlock: FlatBlock = { id: `q-${no}`, kind: "question", sectionIndex: si, no, question: q };
        blocks.push(qBlock);
        map.set(qBlock.id, qBlock);
      });
      summaries.push({ name: sec.name, count: sec.questions.length, startNo, endNo: no });
    });
    return { flatBlocks: blocks, blockMap: map, coverSections: summaries };
  }, [sections]);

  useIsomorphicLayoutEffect(() => {
    let cancelled = false;

    function measure() {
      const root = measureRef.current;
      if (!root || cancelled) return;
      const pageProbe = root.querySelector<HTMLElement>("[data-measure-page]");
      const headerEl = root.querySelector<HTMLElement>("[data-measure-header]");
      if (!pageProbe) return;

      const pageHeightPx = pageProbe.getBoundingClientRect().height;
      const firstPageHeaderPx = headerEl ? headerEl.getBoundingClientRect().height + 12 : 0;
      const items: LayoutItem[] = [];
      for (const b of flatBlocks) {
        const el = root.querySelector<HTMLElement>(`[data-measure-id="${b.id}"]`);
        const h = el ? Math.ceil(el.getBoundingClientRect().height) : 40;
        items.push({ id: b.id, kind: b.kind, heightPx: h, sectionIndex: b.sectionIndex });
      }
      const next = paginateBooklet({
        pageHeightPx,
        firstPageHeaderPx,
        cols,
        sectionBreaks: settings.sectionBreaks,
        itemGapPx: density.gapPx,
        items,
      });
      setResult(next);
      onLayoutChange?.({
        questionPages: next.pages.length,
        totalPages: next.pages.length + (settings.cover ? 1 : 0),
        orphanQuestionCount: next.orphanQuestionCount,
        suggestFit: next.suggestFit,
      });
    }

    measure();
    const root = measureRef.current;
    const imgs = root ? Array.from(root.querySelectorAll("img")) : [];
    const pendingImgs = imgs.filter((img) => !img.complete);
    const onImgDone = () => measure();
    pendingImgs.forEach((img) => {
      img.addEventListener("load", onImgDone, { once: true });
      img.addEventListener("error", onImgDone, { once: true });
    });
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) measure();
      });
    }

    return () => {
      cancelled = true;
      pendingImgs.forEach((img) => {
        img.removeEventListener("load", onImgDone);
        img.removeEventListener("error", onImgDone);
      });
    };
  }, [flatBlocks, cols, settings.fontSize, settings.arabicScale, settings.density, settings.sectionBreaks, settings.cover, settings.quote, teacherCopy, qrUrl, student, onLayoutChange, density.gapPx]);

  const imgSrc = (id: string) => (imageUrlFor ? imageUrlFor(id) : `/api/org/question-bank/questions/${id}/image`);

  const bookletStyle = {
    fontSize: `${fontSizePx}px`,
    lineHeight: density.lineHeight,
    "--arabic-scale": String(settings.arabicScale),
  } as React.CSSProperties;

  const headerNode = (
    <div>
      {teacherCopy && (
        <div className="mb-2 border-2 border-black py-0.5 text-center text-xs font-bold tracking-[0.2em] uppercase">
          ÖĞRETMEN NÜSHASI · CEVAPLI
        </div>
      )}
      <header className="flex items-stretch gap-4 border-b-2 border-black pb-2.5">
        <div className="min-w-0 flex-1">
          <h2 className="text-[1.25em] leading-tight font-bold">{examName}</h2>
          <div className="mt-2 grid grid-cols-[auto_1fr_auto_7.5rem] items-end gap-x-2 text-[0.9em]">
            <span>Adı Soyadı:</span>
            <span className={student ? "font-semibold" : "border-b border-dotted border-black"}>{student?.name}</span>
            <span>Numara:</span>
            <span className={student ? "font-semibold" : "border-b border-dotted border-black"}>{student?.studentNo}</span>
          </div>
        </div>
        {qrUrl && (
          <div className="flex w-[22mm] shrink-0 flex-col items-center justify-center text-center">
            <QrCode text={qrUrl} size="19mm" title="Çözümler" />
            <span className="mt-0.5 text-[8px] leading-tight">{worksheet ? "Çözümler" : "Çözümler · sınavdan sonra"}</span>
          </div>
        )}
        {showBookletLetter && (
          <div className="flex w-18 shrink-0 flex-col items-center justify-center rounded border-2 border-black">
            <span className="text-[9px] tracking-wide uppercase">Kitapçık</span>
            <span className="text-3xl leading-none font-bold">{booklet}</span>
          </div>
        )}
      </header>
      {showHeaderQuote && (
        <p className="mt-2 border-b border-black/25 pb-1.5 text-center text-[0.95em] font-bold italic text-black">
          <span dir="auto" className="whitespace-pre-wrap"><Emphasis text={settings.quote.trim()} /></span>
        </p>
      )}
    </div>
  );

  function renderBlock(block: FlatBlock) {
    if (block.kind === "section") {
      return (
        <h3 className="bg-black px-2 py-1 text-[0.92em] font-bold text-white [print-color-adjust:exact]">
          {block.name} <span className="font-normal">({block.count} soru)</span>
        </h3>
      );
    }
    const q = block.question;
    return (
      <div className="flex gap-1.5">
        <b className="w-6 shrink-0 pt-0.5 text-right">{block.no}.</b>
        {q?.content ? (
          <div className="min-w-0 flex-1">
            <QuestionView
              type={q.type}
              content={q.content}
              imageSrc={q.hasImage ? imgSrc(q.id) : null}
              answer={teacherCopy ? q.resolvedAnswer : undefined}
              print
              teacherPrint={teacherCopy}
              optical={!worksheet}
              narrow={cols === 2}
            />
          </div>
        ) : q ? (
          <div className="relative min-w-0 flex-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı görsel */}
            <img
              src={imgSrc(q.id)}
              alt={`${block.no}. soru`}
              className="block h-auto max-h-[230mm] max-w-full object-contain"
              style={{ width: q.widthMm ? `min(100%, ${q.widthMm}mm)` : "100%" }}
            />
            {teacherCopy && q.resolvedAnswer && (
              <p className="mt-1 inline-block rounded border border-black px-1.5 py-0.5 text-[0.85em] font-bold">
                Cevap: {q.resolvedAnswer}
              </p>
            )}
          </div>
        ) : (
          <div className="h-16 flex-1 border border-dashed border-black/40" />
        )}
      </div>
    );
  }

  // Ölçüm için gerçek sütun genişliği: 210mm - 24mm padding = 186mm; 2 sütunda (186 - 8) / 2 = 89mm
  const measureColWidth = cols === 2 ? "89mm" : "186mm";
  const pages = result?.pages ?? [{ hasHeader: true, columns: [flatBlocks.map((b) => ({ id: b.id, kind: b.kind, heightPx: 0, sectionIndex: b.sectionIndex }))] }];
  const totalBookletPages = pages.length + (settings.cover ? 1 : 0);
  const needsBlankPad = padToEvenPages && totalBookletPages % 2 === 1;

  return (
    <div style={bookletStyle}>
      {/* Gizli ölçüm alanı: baskıyla birebir aynı genişlik ve yazı ayarlarıyla ölçer */}
      <div
        ref={measureRef}
        aria-hidden="true"
        className="no-print pointer-events-none fixed top-0 -left-[10000px] bg-white text-black"
        style={{ width: "186mm", visibility: "hidden", ...bookletStyle }}
      >
        {/* Net kullanılabilir sayfa yüksekliği: 297 - 12 (üst) - 14 (alt) - 8 (sayfa no) = 263mm */}
        <div data-measure-page style={{ height: "263mm" }} />
        <div data-measure-header>{headerNode}</div>
        <div style={{ width: measureColWidth }}>
          {flatBlocks.map((b) => (
            <div key={b.id} data-measure-id={b.id}>
              {renderBlock(b)}
            </div>
          ))}
        </div>
      </div>

      {/* Gerçek A4 sayfaları (ekranda ve baskıda birebir aynı) */}
      <div className="space-y-4 print:space-y-0">
        {settings.cover && (
          <BookletCover
            institutionName={institutionName}
            examName={examName}
            examDate={examDate}
            booklet={booklet}
            showBookletLetter={showBookletLetter}
            sections={coverSections}
            student={student}
            notes={settings.coverNotes}
            quote={settings.quote}
            signature={settings.coverSignature}
            teacherCopy={teacherCopy}
          />
        )}

        {pages.map((page, pi) => (
          <article
            key={pi}
            className="booklet-a4-page mx-auto flex flex-col bg-white px-[12mm] pt-[12mm] pb-[10mm] text-black shadow-sm ring-1 ring-rule print:shadow-none print:ring-0"
          >
            {page.hasHeader && <div className="mb-3 shrink-0">{headerNode}</div>}

            <div
              className="grid min-h-0 flex-1 overflow-hidden"
              style={{
                gridTemplateColumns: cols === 2 ? "minmax(0, 1fr) minmax(0, 1fr)" : "minmax(0, 1fr)",
                columnGap: cols === 2 ? "8mm" : undefined,
              }}
            >
              {page.columns.map((col, ci) => (
                <div
                  key={ci}
                  className={cols === 2 && ci === 1 ? "relative min-w-0 before:pointer-events-none before:absolute before:top-0 before:bottom-0 before:-left-[4mm] before:w-px before:bg-black/25" : "min-w-0"}
                >
                  <div className="flex flex-col" style={{ gap: `${density.gapPx}px` }}>
                    {col.map((it) => {
                      const block = blockMap.get(it.id);
                      if (!block) return null;
                      return <div key={it.id}>{renderBlock(block)}</div>;
                    })}
                  </div>
                </div>
              ))}
            </div>

            <footer className="mt-2 flex h-[6mm] shrink-0 items-end justify-between border-t border-black/15 pt-1 text-[10px] text-black/60">
              <span className="truncate">{examName}{showBookletLetter ? ` · ${booklet} Kitapçığı` : ""}</span>
              <span className="shrink-0 tabular-nums">Sayfa {pi + 1} / {pages.length}</span>
            </footer>
          </article>
        ))}

        {needsBlankPad && (
          <div
            className="booklet-a4-page hidden items-center justify-center bg-white text-xs text-black/40 print:flex"
            aria-hidden="true"
          >
            Bu sayfa çift taraflı baskı için boş bırakılmıştır.
          </div>
        )}
      </div>
    </div>
  );
}
