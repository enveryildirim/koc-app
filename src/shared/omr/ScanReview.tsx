"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CHOICES, type FormSpec } from "./layout";
import { pendingQuestions, scanNumber, type Sheet } from "./session";

export type KeyItem = { points: number; correct: number[]; number: number; section?: string };

type Props = {
  sheet: Sheet;
  spec: FormSpec;
  keyItems: KeyItem[];
  students: [string, string][];
  /** Formu henüz okunmamış öğrencilerin numaraları; seçim listesinde önce gelirler. */
  missing: ReadonlySet<string>;
  version?: string;
  duplicate: boolean;
  wrongPer: number;
  ready: boolean;
  nextNumber?: number;
  onEdit: (update: Partial<Sheet>) => void;
  onClose: () => void;
  onRetry: () => void;
  onNext: () => void;
  onKeep: () => void;
};

export default function ScanReview({ sheet, spec, keyItems, students, missing, version, duplicate, wrongPer, ready, nextNumber, onEdit, onClose, onRetry, onNext, onKeep }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [all, setAll] = useState(false);
  const flagged = pendingQuestions(sheet);
  const [focus, setFocus] = useState<{ index: number; click: number } | null>(() => flagged.length ? { index: flagged[0], click: 0 } : null);
  const question = focus && flagged.includes(focus.index) ? focus.index : flagged[0];
  const indexes = all ? spec.questions.map((_, i) => i) : question === undefined ? [] : [question];
  const remainingIndex = question === undefined ? -1 : flagged.indexOf(question);
  const number = scanNumber(sheet.studentNo);
  const student = students.find(([no]) => no === number);
  const resolved = !!student;
  const printedIdentity = sheet.scan?.studentSource === "id";
  const uncertainIdentity = !sheet.studentConfirmed && (sheet.scan?.studentIssue || (spec.personal && !printedIdentity));
  const [editIdentity, setEditIdentity] = useState(!resolved || !!uncertainIdentity);
  const booklets = spec.booklets ?? ["A"];
  const selectable = sheet.status === "done";
  const [editBooklet, setEditBooklet] = useState(!sheet.booklet);
  const [showKey, setShowKey] = useState(false);
  const stats = { right: 0, wrong: 0, blank: 0 };
  if (sheet.booklet) keyItems.forEach((key, index) => {
    if (!key.correct.length || flagged.includes(index)) return;
    const picked = sheet.answers[index] ?? [];
    if (!picked.length) stats.blank++;
    else if (picked.length === 1 && key.correct.includes(picked[0])) stats.right++;
    else stats.wrong++;
  });
  const options = (list: [string, string][]) => list.map(([no, label]) => <option key={no} value={no}>{label} · {no}</option>);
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
        requestAnimationFrame(() => dialog.current?.querySelector<HTMLButtonElement>(`[data-question="${next}"]`)?.focus({ preventScroll: true }));
      } else {
        requestAnimationFrame(() => dialog.current?.querySelector<HTMLButtonElement>(version && version !== sheet.replace ? "[data-use-reading]" : "[data-review-next]")?.focus());
      }
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="optik-inceleme-baslik" onClose={onClose} className="m-auto h-[calc(100dvh-1rem)] max-h-none w-[calc(100vw-1rem)] max-w-[76rem] overflow-hidden rounded-xl border border-rule bg-surface p-0 text-graphite backdrop:bg-black/65 md:h-[min(90dvh,53rem)] md:w-[calc(100vw-2rem)]">
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-rule px-3 py-2">
          <div className="min-w-0">
            <h2 id="optik-inceleme-baslik" className="card-title">{sheet.number}. form</h2>
            <p className="truncate text-xs text-lead" title={sheet.fileName}>{student?.[1] ?? sheet.fileName}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={onRetry}>Tekrar çek</button>
            <button type="button" autoFocus className="btn-secondary px-2 py-1 text-xs" onClick={() => dialog.current?.close()}>Kapat</button>
          </div>
        </header>
        <div className={`grid min-h-0 flex-1 ${selectable ? "grid-rows-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:grid-rows-1" : "grid-rows-[minmax(0,1fr)_auto]"}`}>
          <div className="min-h-0 min-w-0">
            <PhotoPane sheet={sheet} focus={focus} focusLabel={focus ? nameOf(focus.index) : undefined} />
          </div>
          {!selectable && sheet.error && <p role="alert" className="border-t border-rule px-3 py-2 text-sm text-amber-800 dark:text-amber-300">{sheet.error}</p>}
          {selectable && (
            <section aria-label="Formun cevapları" className="min-h-0 overflow-y-auto overscroll-contain border-t border-rule px-3 py-2.5 md:border-l md:border-t-0 md:p-4">
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-rule pb-2 text-xs">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="num text-lead">{resolved ? `Öğrenci no ${number}` : "Öğrenci eşleşmedi"}</span>
                  {booklets.length > 1 && <button type="button" aria-expanded={editBooklet} onClick={() => setEditBooklet(!editBooklet)} className={sheet.booklet ? "font-medium underline decoration-rule underline-offset-4" : "font-semibold text-amber-800 underline dark:text-amber-300"}>{sheet.booklet ? `Kitapçık ${sheet.booklet}` : "Kitapçık seç"}</button>}
                  {spec.examCode && <span className="text-lead">{sheet.scan?.paperCode ? "Sınav kodu doğrulandı" : "Kodsuz baskı"}</span>}
                </div>
                {!printedIdentity && <button type="button" aria-expanded={editIdentity} className="font-medium underline decoration-rule underline-offset-4" onClick={() => setEditIdentity(!editIdentity)}>{editIdentity ? "Öğrenciyi gizle" : "Öğrenciyi düzenle"}</button>}
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {editIdentity && sheet.nameStrip && <img src={sheet.nameStrip} alt="Formdaki ad satırı" className="mt-2 block w-full max-w-md rounded border border-rule" />}
              {editIdentity && !printedIdentity && <div className="grid gap-2 pt-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <label className="min-w-0">
                  <span className="label">Öğrenci</span>
                  <select value={resolved ? number : ""} className="input" disabled={printedIdentity} onChange={(e) => onEdit({ studentNo: e.target.value, studentConfirmed: true, replace: undefined })}>
                    <option value="">Öğrenci seçin</option>
                    {missing.size ? <>
                      <optgroup label="Formu eksik olanlar">{options(students.filter(([no]) => missing.has(no)))}</optgroup>
                      <optgroup label="Diğer öğrenciler">{options(students.filter(([no]) => !missing.has(no)))}</optgroup>
                    </> : options(students)}
                  </select>
                </label>
                <label>
                  <span className="label">Öğrenci numarası</span>
                  <input className="input num" inputMode="numeric" maxLength={40} value={sheet.studentNo} readOnly={printedIdentity} onChange={(e) => onEdit({ studentNo: e.target.value, studentConfirmed: true, replace: undefined })} />
                </label>
              </div>}
              {printedIdentity && !resolved && <p className="mt-2 text-xs text-amber-800 dark:text-amber-300">Kimlik şeridindeki öğrenci bu okutma listesinde bulunamadı.</p>}
              {uncertainIdentity && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-lead">
                <span>{sheet.scan?.studentSource === "invalid" || spec.personal ? "Kimlik şeridi okunamadı." : "Numara kodlaması belirsiz."}</span>
                {resolved && <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => { onEdit({ studentConfirmed: true }); setEditIdentity(false); }}>Numarayı doğrula</button>}
              </div>}
              {booklets.length > 1 && editBooklet && (
                <fieldset className="mt-3">
                  <legend className="label">Kitapçık</legend>
                  <div className="flex flex-wrap items-center gap-2">
                    {booklets.map((booklet) => <button key={booklet} type="button" aria-pressed={sheet.booklet === booklet} className={sheet.booklet === booklet ? "btn-primary" : "btn-secondary"} onClick={() => { onEdit({ booklet }); setEditBooklet(false); }}>{booklet}</button>)}
                    {!sheet.booklet && <span className="text-sm text-amber-800 dark:text-amber-300">Kitapçık okunamadı</span>}
                  </div>
                </fieldset>
              )}
              {sheet.scan && !sheet.scan.oriented && !sheet.orientationConfirmed && <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><span>Yön işareti okunamadı. Fotoğrafın düz olduğunu kontrol edin.</span><button type="button" className="btn-secondary" onClick={() => onEdit({ orientationConfirmed: true })}>Yönü doğrula</button></div>}
              {duplicate && <p className="mt-3 text-sm text-amber-800 dark:text-amber-300">Bu öğrenciye ait birden fazla form var. Doğru okumayı listede “Bunu kullan” ile seçin; form başka öğrencininse öğrenciyi burada düzeltin.</p>}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-2">
                <button type="button" aria-pressed={all} className="text-xs font-medium underline decoration-rule underline-offset-4" onClick={() => setAll(!all)}>{all ? "Sorunlu sorulara dön" : "Tüm cevapları gör"}</button>
                {all ? <label className="flex items-center gap-1.5 text-xs text-lead"><input type="checkbox" checked={showKey} onChange={(e) => setShowKey(e.target.checked)} /> Cevap anahtarı</label> : (
                  <div className="flex items-center gap-1.5">
                    <span className="num text-xs text-lead" aria-live="polite">{flagged.length} soru kaldı</span>
                    {flagged.length > 1 && <>
                      <button type="button" className="btn-secondary px-2 py-1" aria-label="Önceki sorunlu soru" disabled={remainingIndex < 1} onClick={() => selectQuestion(flagged[remainingIndex - 1])}>‹</button>
                      <button type="button" className="btn-secondary px-2 py-1" aria-label="Sonraki sorunlu soru" disabled={remainingIndex >= flagged.length - 1} onClick={() => selectQuestion(flagged[remainingIndex + 1])}>›</button>
                    </>}
                  </div>
                )}
              </div>
              {!indexes.length && <p className="py-3 text-sm text-lead" role="status">Soruların kontrolü tamamlandı.</p>}
              <ol className="divide-y divide-rule">
                {indexes.map((index) => {
                  const picked = sheet.answers[index] ?? [];
                  const pending = flagged.includes(index);
                  const original = sheet.scan?.questions[index];
                  return (
                    <li key={index} className={`py-2.5 ${all && focus?.index === index ? "bg-paper" : ""}`}>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <button type="button" data-question={index} title="Fotoğrafta bu soruya odaklan" className="text-sm font-semibold underline decoration-rule underline-offset-4" onClick={() => selectQuestion(index)}>{nameOf(index)}</button>
                        {pending && <span className="text-xs text-amber-800 dark:text-amber-300">{original?.lightMarks?.length ? `Silik iz · ${original.lightMarks.map((choice) => CHOICES[choice]).join(", ")}` : original?.status === "multiple" ? "Çift işaret" : "Belirsiz"}</span>}
                        {sheet.reviewed.includes(index) && <span className="text-xs text-lead">İncelendi</span>}
                      </div>
                      <div role="group" aria-label={`${nameOf(index)} cevap seçenekleri`} className="mt-2 flex flex-wrap gap-1.5">
                        {CHOICES.slice(0, spec.questions[index].choiceCount).map((choice, position) => {
                          const selected = picked.includes(position);
                          const correct = all && showKey && !!sheet.booklet && keyItems[index]?.correct.includes(position);
                          return <button type="button" key={choice} aria-pressed={selected} aria-label={correct ? `${choice}, cevap anahtarı` : choice} className={`${selected ? "btn-primary" : "btn-secondary"} min-h-9 min-w-9 px-2 ${correct ? "ring-2 ring-emerald-600 ring-offset-1" : ""}`} onClick={() => answer(index, [position])}>{choice}</button>;
                        })}
                        <button type="button" aria-pressed={!picked.length && !pending} className={!picked.length && !pending ? "btn-primary" : "btn-secondary"} onClick={() => answer(index, [])}>Boş</button>
                        {original && original.marked.length > 1 && <button type="button" aria-pressed={picked.length > 1 && !pending} className="btn-secondary" onClick={() => answer(index, original.marked)}>Çift işareti onayla</button>}
                      </div>
                    </li>
                  );
                })}
              </ol>
              {sheet.booklet && keyItems.some((key) => key.correct.length > 0) && (all || !flagged.length) && <p className="num mt-2 text-xs text-lead">{stats.right}D {stats.wrong}Y {stats.blank}B · {(wrongPer ? stats.right - stats.wrong / wrongPer : stats.right).toFixed(2)} net{flagged.length > 0 && " · Kontrol bekleyen sorular hariç"}</p>}
              {version && <div className="mt-3 border-t border-rule pt-2.5">
                <p className="text-sm font-semibold">Bu sınavda kayıtlı bir sonuç var</p>
                <p className="mt-0.5 text-xs text-lead">{version === sheet.replace ? "Formu kaydettiğinizde eski sonuç yeni okumayla değişecek." : "Bu öğrenci için hangi sonucu kullanmak istiyorsunuz?"}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary px-2.5 py-1 text-xs" onClick={onKeep}>Kayıtlı sonucu koru</button>
                  <button type="button" data-use-reading aria-pressed={version === sheet.replace} className={`${version === sheet.replace ? "btn-primary" : "btn-secondary"} px-2.5 py-1 text-xs`} onClick={() => onEdit({ replace: version })}>Yeni okumayı kullan</button>
                </div>
              </div>}
            </section>
          )}
        </div>
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-rule bg-surface px-3 py-2">
          <span className="text-xs text-lead" aria-live="polite">{ready ? "Kayda hazır" : selectable ? "Düzeltmeler listede tutulur" : "Form tekrar çekilmeli"}</span>
          <button type="button" data-review-next className="btn-primary px-3 py-1.5" onClick={nextNumber ? onNext : () => dialog.current?.close()}>{nextNumber ? "Sonraki form" : "Listeye dön"}</button>
        </footer>
      </div>
    </dialog>
  );
}

type PhotoAnchor = { x: number; y: number; left: number; top: number };

function alignPhoto(viewport: HTMLDivElement, photo: HTMLDivElement, anchor: PhotoAnchor) {
  const frame = viewport.getBoundingClientRect();
  const image = photo.getBoundingClientRect();
  viewport.scrollBy(image.left + anchor.x * image.width - frame.left - anchor.left, image.top + anchor.y * image.height - frame.top - anchor.top);
}

function photoAnchor(viewport: HTMLDivElement, photo: HTMLDivElement, clientX: number, clientY: number): PhotoAnchor {
  const frame = viewport.getBoundingClientRect();
  const image = photo.getBoundingClientRect();
  const clamp = (value: number) => Math.max(0, Math.min(1, value));
  return { x: clamp((clientX - image.left) / image.width), y: clamp((clientY - image.top) / image.height), left: clientX - frame.left, top: clientY - frame.top };
}

function PhotoPane({ sheet, focus, focusLabel }: { sheet: Sheet; focus: { index: number; click: number } | null; focusLabel?: string }) {
  const viewport = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; top: number; left: number } | null>(null);
  const anchor = useRef<PhotoAnchor | null>(null);
  const zoomTarget = useRef(1);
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

  useLayoutEffect(() => {
    if (!anchor.current || !viewport.current || !photo.current || !renderedWidth || !renderedHeight) return;
    alignPhoto(viewport.current, photo.current, anchor.current);
    anchor.current = null;
  }, [renderedWidth, renderedHeight, zoom]);

  useEffect(() => {
    if (!focus || !image) return;
    const bubbles = sheet.scan?.questions[focus.index]?.bubbles;
    const element = viewport.current;
    const layer = photo.current;
    if (!bubbles?.length || !element || !layer || !size.width || !size.height) return;
    const first = bubbles[0];
    const last = bubbles[bubbles.length - 1];
    const point = { x: (first.x + last.x) / (2 * image.width), y: (first.y + last.y) / (2 * image.height), left: element.clientWidth / 2, top: element.clientHeight / 2 };
    if (zoomTarget.current >= 3) {
      alignPhoto(element, layer, point);
    } else {
      anchor.current = point;
      zoomTarget.current = 3;
      setZoom(3);
    }
  }, [focus, image, sheet.scan, size.width, size.height]);

  useEffect(() => {
    const element = viewport.current;
    const layer = photo.current;
    if (!image || !element || !layer) return;
    const wheel = (event: WheelEvent) => {
      if (!event.deltaY || !layer.offsetWidth) return;
      event.preventDefault();
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1;
      const delta = Math.max(-120, Math.min(120, event.deltaY * units));
      const next = Math.max(1, Math.min(8, zoomTarget.current * Math.exp(-delta * 0.004)));
      if (next === zoomTarget.current) return;
      anchor.current = photoAnchor(element, layer, event.clientX, event.clientY);
      zoomTarget.current = next;
      setZoom(next);
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [image]);

  function changeZoom(next: number) {
    const element = viewport.current;
    const layer = photo.current;
    if (!element || !layer || next === zoomTarget.current) return;
    const frame = element.getBoundingClientRect();
    const x = element.clientWidth / 2;
    const y = element.clientHeight / 2;
    anchor.current = next === 1 ? { x: 0.5, y: 0.5, left: x, top: y } : photoAnchor(element, layer, frame.left + x, frame.top + y);
    zoomTarget.current = next;
    setZoom(next);
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-paper">
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-rule bg-surface p-2">
        <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => changeZoom(1)} disabled={!image}>Sığdır</button>
        <button type="button" className="btn-secondary px-2 py-1 text-xs" aria-label="Uzaklaştır" onClick={() => changeZoom(Math.max(1, zoom / 1.5))} disabled={!image || zoom <= 1}>−</button>
        <button type="button" className="btn-secondary px-2 py-1 text-xs" aria-label="Yakınlaştır" onClick={() => changeZoom(Math.min(8, zoom * 1.5))} disabled={!image || zoom >= 8}>+</button>
        {sheet.scan && <label className="flex items-center gap-1 px-1 text-xs"><input type="checkbox" checked={overlay} onChange={(e) => setOverlay(e.target.checked)} /> İşaretler</label>}
        {focusLabel && <span className="ml-auto truncate text-xs font-semibold text-lead">{focusLabel}</span>}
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
          <div ref={photo} className="relative m-auto shrink-0" style={{ width: renderedWidth, height: renderedHeight }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="Taranan optik form" src={image.url} draggable={false} className="block h-full w-full select-none" />
            {overlay && sheet.scan && <svg aria-hidden="true" viewBox={`0 0 ${image.width} ${image.height}`} className="pointer-events-none absolute inset-0 h-full w-full">
              {sheet.scan.markers.map(([x, y], i) => <circle key={`corner-${i}`} cx={x} cy={y} r={image.width / 60} fill="none" stroke="#2563eb" strokeWidth={3} />)}
              {sheet.scan.studentBubbles.filter((bubble) => bubble.marked).map((bubble, i) => <circle key={`student-${i}`} cx={bubble.x} cy={bubble.y} r={bubble.r * 1.3} stroke="#16a34a" fill="none" strokeWidth={2} />)}
              {sheet.scan.questions.flatMap((question, index) => question.bubbles.map((bubble, position) => {
                const selected = index === focus?.index;
                const pending = !sheet.reviewed.includes(index) && (question.status === "multiple" || question.status === "uncertain");
                const light = pending && question.lightMarks?.includes(position);
                const marked = sheet.answers[index]?.includes(position);
                if (!selected && !light && !marked && !(pending && !question.lightMarks?.length)) return null;
                return <circle key={`${index}-${position}`} cx={bubble.x} cy={bubble.y} r={bubble.r * 1.35} fill="none" stroke={light ? "#d97706" : selected ? "#2563eb" : pending ? "#d97706" : "#16a34a"} strokeDasharray={light ? "4 3" : undefined} strokeWidth={selected ? 4 : 2.5} />;
              }))}
            </svg>}
          </div>
        </div>}
      </div>
    </div>
  );
}
