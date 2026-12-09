"use client";

import { useEffect, useRef, useState } from "react";
import { CHOICES, type FormSpec } from "./layout";
import { pendingQuestions, scanNumber, type Sheet } from "./session";

export type KeyItem = { points: number; correct: number[]; number: number; section?: string };

type Props = {
  sheet: Sheet;
  spec: FormSpec;
  keyItems: KeyItem[];
  students: [string, string][];
  version?: string;
  duplicate: boolean;
  wrongPer: number;
  onEdit: (update: Partial<Sheet>) => void;
  onClose: () => void;
  onRetry: () => void;
};

export default function ScanReview({ sheet, spec, keyItems, students, version, duplicate, wrongPer, onEdit, onClose, onRetry }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [all, setAll] = useState(false);
  const [mobile, setMobile] = useState<"photo" | "answers">("answers");
  const [focus, setFocus] = useState<{ index: number; click: number } | null>(null);
  const flagged = pendingQuestions(sheet);
  const indexes = all ? spec.questions.map((_, i) => i) : flagged;
  const number = scanNumber(sheet.studentNo);
  const resolved = students.some(([no]) => no === number);
  const printedIdentity = sheet.scan?.studentSource === "id";
  const booklets = spec.booklets ?? ["A"];
  const selectable = sheet.status === "done";
  const stats = { right: 0, wrong: 0, blank: 0 };
  if (sheet.booklet) keyItems.forEach((key, index) => {
    if (!key.correct.length || flagged.includes(index)) return;
    const picked = sheet.answers[index] ?? [];
    if (!picked.length) stats.blank++;
    else if (picked.length === 1 && key.correct.includes(picked[0])) stats.right++;
    else stats.wrong++;
  });
  const nameOf = (index: number) => [keyItems[index]?.section, keyItems[index]?.number ?? index + 1].filter(Boolean).join(" ");

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  function selectQuestion(index: number) {
    setFocus((previous) => ({ index, click: (previous?.click ?? 0) + 1 }));
  }

  function answer(index: number, marks: number[]) {
    onEdit({ answers: sheet.answers.map((answer, i) => i === index ? marks : answer), reviewed: [...new Set([...sheet.reviewed, index])] });
    if (!all) {
      const next = flagged.find((i) => i > index) ?? flagged.find((i) => i < index);
      if (next !== undefined) {
        selectQuestion(next);
        requestAnimationFrame(() => dialog.current?.querySelector<HTMLButtonElement>(`[data-question="${next}"]`)?.focus());
      }
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="optik-inceleme-baslik" onClose={onClose} className="m-auto h-[calc(100dvh-1rem)] max-h-none w-[calc(100vw-1rem)] max-w-[88rem] overflow-hidden rounded-xl border border-rule bg-surface p-0 text-graphite backdrop:bg-black/65 sm:h-[calc(100dvh-3rem)] sm:w-[calc(100vw-3rem)]">
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-rule px-4 py-3">
          <div className="min-w-0">
            <h2 id="optik-inceleme-baslik" className="card-title">{sheet.number}. formu incele</h2>
            <p className="truncate text-xs text-lead">{sheet.fileName}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={onRetry}>Tekrar çek</button>
            <button type="button" autoFocus className="btn-secondary" onClick={() => dialog.current?.close()}>Kapat</button>
          </div>
        </header>
        {selectable && <div className="flex shrink-0 gap-2 border-b border-rule px-4 py-2 md:hidden">
          <button type="button" aria-pressed={mobile === "answers"} className={mobile === "answers" ? "btn-primary" : "btn-secondary"} onClick={() => setMobile("answers")}>Cevaplar</button>
          <button type="button" aria-pressed={mobile === "photo"} className={mobile === "photo" ? "btn-primary" : "btn-secondary"} onClick={() => setMobile("photo")}>Fotoğraf</button>
        </div>}
        <div className={`grid min-h-0 flex-1 ${selectable ? "md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" : ""}`}>
          <div className={`min-h-0 min-w-0 ${selectable && mobile !== "photo" ? "hidden md:block" : ""}`}>
            <PhotoPane sheet={sheet} focus={focus} />
          </div>
          {selectable && (
            <section aria-label="Formun cevapları" className={`min-h-0 overflow-y-auto overscroll-contain p-4 md:border-l md:border-rule ${mobile !== "answers" ? "hidden md:block" : ""}`}>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <label className="min-w-0">
                  <span className="label">Öğrenci</span>
                  <select value={resolved ? number : ""} className="input" disabled={printedIdentity} onChange={(e) => onEdit({ studentNo: e.target.value, studentConfirmed: true, replace: undefined })}>
                    <option value="">Öğrenci seçin</option>
                    {students.map(([no, label]) => <option key={no} value={no}>{label} · {no}</option>)}
                  </select>
                </label>
                <label>
                  <span className="label">Öğrenci numarası</span>
                  <input className="input num" inputMode="numeric" maxLength={40} value={sheet.studentNo} readOnly={printedIdentity} onChange={(e) => onEdit({ studentNo: e.target.value, studentConfirmed: true, replace: undefined })} />
                </label>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-lead">
                {printedIdentity ? (resolved ? "Numara kimlik şeridinden okundu." : "Kimlik şeridindeki öğrenci bu okutma listesinde bulunamadı.") : sheet.scan?.studentSource === "invalid" || spec.personal ? "Kimlik şeridi okunamadı. Öğrenciyi doğrulayın." : sheet.scan?.studentIssue ? "Numara kodlaması belirsiz. Öğrenciyi doğrulayın." : !sheet.scan?.studentNo ? "Öğrenciyi listeden seçebilir veya numarasını yazabilirsiniz." : "Numara kodlama alanından okundu."}
                {resolved && !sheet.studentConfirmed && (sheet.scan?.studentIssue || (spec.personal && sheet.scan?.studentSource !== "id")) && <button type="button" className="btn-secondary" onClick={() => onEdit({ studentConfirmed: true })}>Numarayı doğrula</button>}
              </div>
              {booklets.length > 1 && (
                <fieldset className="mt-3">
                  <legend className="label">Kitapçık</legend>
                  <div className="flex flex-wrap items-center gap-2">
                    {booklets.map((booklet) => <button key={booklet} type="button" aria-pressed={sheet.booklet === booklet} className={sheet.booklet === booklet ? "btn-primary" : "btn-secondary"} onClick={() => onEdit({ booklet })}>{booklet}</button>)}
                    {!sheet.booklet && <span className="text-sm text-amber-800 dark:text-amber-300">Kitapçık okunamadı</span>}
                  </div>
                </fieldset>
              )}
              {sheet.scan && !sheet.scan.oriented && !sheet.orientationConfirmed && <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><span>Yön işareti okunamadı. Fotoğrafın düz olduğunu kontrol edin.</span><button type="button" className="btn-secondary" onClick={() => onEdit({ orientationConfirmed: true })}>Yönü doğrula</button></div>}
              {duplicate && <p className="mt-3 text-sm text-amber-800 dark:text-amber-300">Bu öğrenciye ait birden fazla form var. Kullanacağınız formu listede bırakın.</p>}
              {version && version !== sheet.replace && <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><span>Bu öğrencinin kayıtlı sonucu var.</span><button type="button" className="btn-secondary" onClick={() => onEdit({ replace: version })}>Mevcut sonucu değiştirmeyi onayla</button></div>}
              {version && version === sheet.replace && <p className="mt-3 text-sm text-lead">Kayıtta mevcut sonuç güncellenecek.</p>}
              {sheet.booklet && keyItems.some((key) => key.correct.length > 0) && <p className="num mt-3 text-sm text-lead">{stats.right}D {stats.wrong}Y {stats.blank}B · {(wrongPer ? stats.right - stats.wrong / wrongPer : stats.right).toFixed(2)} net{flagged.length > 0 && " · Kontrol bekleyen sorular hariç"}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-2 border-y border-rule py-2">
                <button type="button" aria-pressed={!all} className={!all ? "btn-primary" : "btn-secondary"} onClick={() => setAll(false)}>Kontrol gerekli ({flagged.length})</button>
                <button type="button" aria-pressed={all} className={all ? "btn-primary" : "btn-secondary"} onClick={() => setAll(true)}>Tüm cevaplar</button>
              </div>
              {!indexes.length && <p className="py-4 text-sm text-lead">Kontrol bekleyen soru yok.</p>}
              <ol className="divide-y divide-rule">
                {indexes.map((index) => {
                  const picked = sheet.answers[index] ?? [];
                  const pending = flagged.includes(index);
                  const original = sheet.scan?.questions[index];
                  return (
                    <li key={index} className={`py-3 ${focus?.index === index ? "bg-paper" : ""}`}>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <button type="button" data-question={index} className="text-sm font-semibold underline decoration-rule underline-offset-4" onClick={() => { selectQuestion(index); setMobile("photo"); }}>{nameOf(index)} · Fotoğrafta gör</button>
                        {pending && <span className="text-xs text-amber-800 dark:text-amber-300">{original?.status === "multiple" ? "Çift işaret" : "Belirsiz"}</span>}
                        {sheet.reviewed.includes(index) && <span className="text-xs text-lead">İncelendi</span>}
                      </div>
                      <div role="group" aria-label={`${nameOf(index)} cevap seçenekleri`} className="mt-2 flex flex-wrap gap-1.5">
                        {CHOICES.slice(0, spec.questions[index].choiceCount).map((choice, position) => {
                          const selected = picked.includes(position);
                          const correct = !!sheet.booklet && keyItems[index]?.correct.includes(position);
                          return <button type="button" key={choice} aria-pressed={selected} aria-label={correct ? `${choice}, cevap anahtarı` : choice} className={`${selected ? "btn-primary" : "btn-secondary"} min-h-9 min-w-9 px-2 ${correct ? "ring-2 ring-emerald-600 ring-offset-1" : ""}`} onClick={() => answer(index, [position])}>{choice}</button>;
                        })}
                        <button type="button" aria-pressed={!picked.length && !pending} className={!picked.length && !pending ? "btn-primary" : "btn-secondary"} onClick={() => answer(index, [])}>Boş</button>
                        {original && original.marked.length > 1 && <button type="button" aria-pressed={picked.length > 1 && !pending} className="btn-secondary" onClick={() => answer(index, original.marked)}>Çift işareti onayla</button>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
        </div>
      </div>
    </dialog>
  );
}

function PhotoPane({ sheet, focus }: { sheet: Sheet; focus: { index: number; click: number } | null }) {
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; top: number; left: number } | null>(null);
  const center = useRef<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [overlay, setOverlay] = useState(true);
  const image = sheet.image;

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setSize({ width: element.clientWidth, height: element.clientHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fit = image && size.width && size.height ? Math.min(size.width / image.width, size.height / image.height, 1) : 0;
  const renderedWidth = image ? image.width * fit * zoom : 0;
  const renderedHeight = image ? image.height * fit * zoom : 0;

  useEffect(() => {
    if (!focus || !image) return;
    const bubbles = sheet.scan?.questions[focus.index]?.bubbles;
    if (!bubbles?.length) return;
    const first = bubbles[0];
    const last = bubbles[bubbles.length - 1];
    center.current = { x: (first.x + last.x) / (2 * image.width), y: (first.y + last.y) / (2 * image.height) };
    setZoom((prior) => (prior < 3 ? 3 : prior));
    const frame = requestAnimationFrame(() => {
      const element = viewport.current;
      const point = center.current;
      if (!element || !point || !element.clientHeight) return;
      element.scrollTo(point.x * element.scrollWidth - element.clientWidth / 2, point.y * element.scrollHeight - element.clientHeight / 2);
    });
    return () => cancelAnimationFrame(frame);
  }, [focus, image, sheet.scan, size.width, size.height]);

  function changeZoom(next: number) {
    const element = viewport.current;
    const point = next === 1 || !element ? { x: 0.5, y: 0.5 } : {
      x: (element.scrollLeft + element.clientWidth / 2) / element.scrollWidth,
      y: (element.scrollTop + element.clientHeight / 2) / element.scrollHeight,
    };
    center.current = point;
    setZoom(next);
    requestAnimationFrame(() => {
      if (element) element.scrollTo(point.x * element.scrollWidth - element.clientWidth / 2, point.y * element.scrollHeight - element.clientHeight / 2);
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-paper">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-rule bg-surface p-2">
        <button type="button" className="btn-secondary" onClick={() => changeZoom(1)} disabled={!image}>Ekrana sığdır</button>
        <button type="button" className="btn-secondary" aria-label="Uzaklaştır" onClick={() => changeZoom(Math.max(1, zoom / 1.5))} disabled={!image || zoom <= 1}>−</button>
        <button type="button" className="btn-secondary" aria-label="Yakınlaştır" onClick={() => changeZoom(Math.min(8, zoom * 1.5))} disabled={!image || zoom >= 8}>+</button>
        {sheet.scan && <label className="flex items-center gap-1.5 px-1 text-sm"><input type="checkbox" checked={overlay} onChange={(e) => setOverlay(e.target.checked)} /> Okuma işaretleri</label>}
      </div>
      {!image && <p className="p-4 text-sm text-lead">Görüntü açılamadı. Formu yeniden yükleyin.</p>}
      <div ref={viewport} tabIndex={0} aria-label="Kaydırılabilir form fotoğrafı" className={`min-h-0 flex-1 overflow-auto overscroll-contain ${zoom > 1 ? "cursor-grab active:cursor-grabbing" : ""}`} onPointerDown={(e) => {
        if (e.pointerType === "touch" || e.button !== 0 || zoom <= 1) return;
        const element = e.currentTarget;
        drag.current = { x: e.clientX, y: e.clientY, top: element.scrollTop, left: element.scrollLeft };
        element.setPointerCapture(e.pointerId);
      }} onPointerMove={(e) => {
        if (!drag.current) return;
        e.currentTarget.scrollTo(drag.current.left + drag.current.x - e.clientX, drag.current.top + drag.current.y - e.clientY);
      }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}>
        {image && <div className="flex min-h-full min-w-full" style={{ width: renderedWidth, height: renderedHeight }}>
          <div className="relative m-auto shrink-0" style={{ width: renderedWidth, height: renderedHeight }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="Taranan optik form" src={image.url} draggable={false} className="block h-full w-full select-none" />
            {overlay && sheet.scan && <svg aria-hidden="true" viewBox={`0 0 ${image.width} ${image.height}`} className="pointer-events-none absolute inset-0 h-full w-full">
              {sheet.scan.markers.map(([x, y], i) => <circle key={`corner-${i}`} cx={x} cy={y} r={image.width / 60} fill="none" stroke="#2563eb" strokeWidth={3} />)}
              {sheet.scan.studentBubbles.filter((bubble) => bubble.marked).map((bubble, i) => <circle key={`student-${i}`} cx={bubble.x} cy={bubble.y} r={bubble.r * 1.3} stroke="#16a34a" fill="none" strokeWidth={2} />)}
              {sheet.scan.questions.flatMap((question, index) => question.bubbles.map((bubble, position) => {
                const selected = index === focus?.index;
                const pending = !sheet.reviewed.includes(index) && (question.status === "multiple" || question.status === "uncertain");
                if (!selected && !pending && !sheet.answers[index]?.includes(position)) return null;
                return <circle key={`${index}-${position}`} cx={bubble.x} cy={bubble.y} r={bubble.r * 1.35} fill="none" stroke={selected ? "#2563eb" : pending ? "#d97706" : "#16a34a"} strokeWidth={selected ? 4 : 2.5} />;
              }))}
            </svg>}
          </div>
        </div>}
      </div>
    </div>
  );
}
