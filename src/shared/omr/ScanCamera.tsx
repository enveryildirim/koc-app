"use client";

import { Camera, Check, CircleAlert, Copy, ScanLine } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ARMED, HELD, MAX_AUTO_TRIES, nextAuto, PREVIEW_INTERVAL_MS } from "./auto-capture";
import { WRONG_FORM } from "./form-code";
import { MARKERS } from "./layout";
import { pagePrint, type PagePrint } from "./page-change";
import { locatePage } from "./page-geometry";
import { MAX_PHOTO_DIM, photoQualityHint } from "./photo-quality";
import type { ClassProgress } from "./roster";
import type { ScanState } from "./session";
import styles from "./ScanCamera.module.css";

const FRAME_HINT = "Dört siyah kareyi kadraja alın. Gerekirse kamerayı yaklaştırın.";
const MARKER_RATIO = (MARKERS[1][0] - MARKERS[0][0]) / (MARKERS[2][1] - MARKERS[1][1]);
const CORNER_EDGES = ["border-t-2 border-l-2", "border-t-2 border-r-2", "border-b-2 border-r-2", "border-b-2 border-l-2"];
const CAMERA_DENIED = "Kamera izni verilmedi. Tarayıcıdan izin verin veya dosya yükleyin.";
const CAMERA_FAILED = "Kamera açılamadı. Başka bir uygulama kamerayı kullanıyorsa kapatıp yeniden deneyin.";

export type CameraReading = {
  number: number;
  state: ScanState;
  label: string;
  student?: string;
  detail?: string;
  /** Bu form daha önce okutulmuş; yeni çekim listeye eklenmedi. */
  repeat?: boolean;
};

type Props = {
  reading?: CameraReading;
  retry?: number;
  totals: Pick<Record<ScanState, number>, "ready" | "review" | "retry">;
  /** Seçili sınıfların durumu; sınıf yoksa boş */
  progress: ClassProgress[];
  hasSheets: boolean;
  /** Form net ve sabit durunca kendiliğinden çekilsin mi */
  auto: boolean;
  onAuto: (on: boolean) => void;
  onCapture: (image: Blob, replace?: number) => void;
  onFiles: (files: File[], replace?: number) => void;
  onSkipRetry: () => void;
  onClose: (review: boolean) => void;
};

type Frame = {
  message: string;
  clear: boolean;
  corners?: number[][];
  /** Kâğıdın içeriği: üst üste duran formlarda kâğıdın değiştiği bundan anlaşılır */
  print?: PagePrint;
  /** Form çekildi, kâğıdın değişmesi bekleniyor */
  held?: boolean;
};

const RESULT_TEXT: Partial<Record<ScanState | "repeat", string>> = {
  ready: "Okundu", review: "Okundu, sonra kontrol edilecek", retry: "Aynı kâğıdı tutun", repeat: "Zaten okutuldu",
};

const WAITING_FRAME: Frame = { message: FRAME_HINT, clear: false };

export default function ScanCamera({ reading, retry, totals, progress, hasSheets, auto, onAuto, onCapture, onFiles, onSkipRetry, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const finish = useRef(false);
  const capturing = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [size, setSize] = useState<{ width: number; height: number }>();
  const [taking, setTaking] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [captureError, setCaptureError] = useState("");
  const [frame, setFrame] = useState(WAITING_FRAME);
  const capture = useRef(ARMED);
  const lastPrint = useRef<PagePrint>(undefined);
  const failures = useRef(0);

  const processing = reading?.state === "queued" || reading?.state === "reading";
  const busy = taking || processing;
  const replacement = retry ?? (reading?.state === "retry" ? reading.number : undefined);
  // Listeden seçilen formu yeniden çekerken kadrajda başka kâğıt olabilir; o yüzden düğme beklenir.
  const automatic = auto && retry === undefined;
  const outcome = !reading || processing ? undefined : reading.repeat ? "repeat" : reading.state;
  const wrongForm = reading?.detail === WRONG_FORM;
  const total = progress.reduce((sum, c) => sum + c.total, 0);
  const missing = progress.flatMap((c) => c.missing);
  const counts = [
    total ? `${total - missing.length} / ${total} okutuldu` : totals.ready ? `${totals.ready} kayda hazır` : "",
    totals.review ? `${totals.review} kontrol gerekli` : "",
    totals.retry ? `${totals.retry} tekrar çekilecek` : "",
  ].filter(Boolean).join(" · ");

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    const source = video.current;
    if (!source) return;
    let active = true;
    let stream: MediaStream | undefined;
    let track: MediaStreamTrack | undefined;

    function disconnected() {
      setSize(undefined);
      setCameraError("Kamera bağlantısı kesildi. Kamerayı yeniden açın.");
    }

    async function start() {
      if (!source) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Kamera bu adreste açılamıyor. HTTPS üzerinden açın veya dosya yükleyin.");
        return;
      }
      try {
        const next = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        });
        if (!active) {
          next.getTracks().forEach((item) => item.stop());
          return;
        }
        stream = next;
        track = stream.getVideoTracks()[0];
        track?.addEventListener("ended", disconnected, { once: true });
        source.srcObject = stream;
      } catch (failure) {
        if (active) {
          setCameraError(failure instanceof DOMException && failure.name === "NotAllowedError" ? CAMERA_DENIED : CAMERA_FAILED);
        }
      }
    }

    void start();
    return () => {
      active = false;
      track?.removeEventListener("ended", disconnected);
      stream?.getTracks().forEach((item) => item.stop());
      source.srcObject = null;
    };
  }, [attempt]);

  useEffect(() => {
    const source = video.current;
    if (!size || !source || cameraError) return;
    // Önizlemede küçük köşe işaretlerinin birkaç piksele düşmesini önle.
    const max = Math.max(size.width, size.height);
    const shrink = Math.min(1, 720 / max);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(size.width * shrink);
    canvas.height = Math.round(size.height * shrink);
    const { width, height } = canvas;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    let previousMessage = "";
    capture.current = ARMED;

    function inspectFrame() {
      if (!source || !context || source.readyState < 2 || capturing.current) return;
      let next: Frame = WAITING_FRAME;
      try {
        context.drawImage(source, 0, 0, width, height);
        const image = context.getImageData(0, 0, width, height);
        const page = locatePage(image);
        const hint = photoQualityHint(image, page, 2 * Math.max(width, height) / Math.min(max, MAX_PHOTO_DIM));
        next = {
          message: hint ?? "Köşeler net. Formu okutabilirsiniz.",
          clear: !hint,
          corners: page.markers.map(([x, y]) => [x / width, y / height]),
          print: pagePrint(image, page.dark, page.matrix),
        };
      } catch {
        // Canlı görüntüde dört köşe bir sonraki karede tekrar görünebilir.
      }
      if (next.print) lastPrint.current = next.print;
      const { automatic, ready, takePhoto } = live.current;
      if (automatic) {
        const wasHeld = capture.current.phase === "held";
        const step = nextAuto(capture.current, next, ready);
        capture.current = step.state;
        const held = step.state.phase === "held";
        if (wasHeld && !held) failures.current = 0; // kâğıt değişti
        if (held && next.corners) next = { ...next, held, message: "Sıradaki formu yerleştirin." };
        else if (next.clear) next = { ...next, message: "Sabit tutun, kendiliğinden çekilecek." };
        if (step.capture) takePhoto();
      }
      if (!next.clear || next.message === previousMessage) setFrame(next);
      previousMessage = next.message;
    }

    inspectFrame();
    const interval = window.setInterval(inspectFrame, PREVIEW_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [size, cameraError]);

  // Okuma bitince titret (destekleyen telefonda). Okunamayan kâğıdı yerinden oynatmadan birkaç kez daha dene.
  useEffect(() => {
    if (!outcome) return;
    navigator.vibrate?.(outcome === "ready" ? 80 : [60, 60, 60]);
    if (outcome !== "retry") failures.current = 0;
    else if (++failures.current < MAX_AUTO_TRIES && !wrongForm) capture.current = ARMED;
  }, [outcome, reading?.number, wrongForm]);

  function retryCamera() {
    setCameraError("");
    setCaptureError("");
    setFrame(WAITING_FRAME);
    setAttempt((value) => value + 1);
  }

  function updateSize(source: HTMLVideoElement) {
    if (source.readyState < 2) return;
    const { videoWidth: width, videoHeight: height } = source;
    if (width && height) {
      setSize((before) => before?.width === width && before.height === height ? before : { width, height });
    }
  }

  function takePhoto() {
    const source = video.current;
    if (!size || !source || source.readyState < 2 || cameraError || busy || capturing.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = source.videoWidth;
    canvas.height = source.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return setCaptureError("Görüntü alınamadı. Tekrar çekin.");

    setCaptureError("");
    capturing.current = true;
    capture.current = { ...HELD, print: lastPrint.current }; // düğmeyle çekilen kâğıt da kendiliğinden ikinci kez çekilmesin
    setTaking(true);
    function receive(image: Blob | null) {
      capturing.current = false;
      if (!dialog.current?.open) return;
      setTaking(false);
      if (image) onCapture(image, replacement);
      else setCaptureError("Görüntü alınamadı. Tekrar çekin.");
    }

    try {
      context.drawImage(source, 0, 0);
      canvas.toBlob(receive, "image/jpeg", 0.94);
    } catch {
      receive(null);
    }
  }

  // Önizleme döngüsü her karede güncel durumu görsün diye.
  const live = useRef({ automatic, ready: !busy, takePhoto });
  useEffect(() => {
    live.current = { automatic, ready: !busy, takePhoto };
  });

  function close(review: boolean) {
    finish.current = review;
    dialog.current?.close();
  }

  const next = !total || missing.length > 3 ? "Sıradaki formu yerleştirin."
    : missing.length ? `Kalan: ${missing.map(({ name }) => name).join(", ")}` : "Bütün formlar okutuldu, eksik yok.";
  const inReview = outcome === "review" || outcome === "retry";
  const ReadingIcon = inReview ? CircleAlert : outcome === "repeat" ? Copy : outcome ? Check : ScanLine;
  const readingColor = inReview ? "text-amber-800 dark:text-amber-300" : outcome === "repeat" ? "text-sky-800 dark:text-sky-300" : outcome ? "text-emerald-800 dark:text-emerald-300" : "text-lead";
  const videoRatio = size ? size.width / size.height : 1;
  const guideWidth = 0.42 * Math.min(1, MARKER_RATIO / videoRatio);
  const guideHeight = 0.42 * Math.min(1, videoRatio / MARKER_RATIO);
  const corners = frame.corners ?? [
    [0.5 - guideWidth, 0.5 - guideHeight], [0.5 + guideWidth, 0.5 - guideHeight],
    [0.5 + guideWidth, 0.5 + guideHeight], [0.5 - guideWidth, 0.5 + guideHeight],
  ];
  const frameColor = frame.held ? "border-white" : frame.clear ? "border-emerald-300" : frame.corners ? "border-amber-200" : "border-white";

  return (
    <dialog ref={dialog} aria-labelledby="optik-kamera-baslik" onClose={() => onClose(finish.current)} className={styles.dialog}>
      <div className={styles.layout}>
        <header className={`${styles.header} flex items-center justify-between gap-2 border-b border-rule`}>
          <div className="min-w-0">
            <h2 id="optik-kamera-baslik" className="text-base leading-tight font-semibold">Optik okutma</h2>
            {counts && <p className="num mt-0.5 text-xs leading-tight text-lead">{counts}</p>}
          </div>
          <button type="button" autoFocus className="btn-secondary min-h-11 shrink-0" disabled={taking} onClick={() => close(hasSheets)}>
            {hasSheets ? "Bitir ve incele" : "Kapat"}
          </button>
        </header>

        <div className={styles.view}>
          <div className={styles.stage}>
            <div className={styles.picture} style={size ? { maxWidth: `${100 * videoRatio}cqh`, maxHeight: `${100 / videoRatio}cqw` } : undefined}>
              <video ref={video} autoPlay playsInline muted onLoadedData={(event) => updateSize(event.currentTarget)}
                onPlaying={(event) => updateSize(event.currentTarget)} onResize={(event) => updateSize(event.currentTarget)} aria-label="Canlı form görüntüsü"
                className={`absolute inset-0 h-full w-full object-contain ${cameraError ? "invisible" : ""}`} />
              {size && !cameraError && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                  {corners.map(([x, y], index) => (
                    <span key={index} style={{ left: `${100 * x}%`, top: `${100 * y}%` }}
                      className={`${styles.corner} ${frame.corners ? "size-4 rounded-sm border-2" : `size-6 ${CORNER_EDGES[index]}`} ${frameColor}`} />
                  ))}
                </div>
              )}
            </div>
            {reading && outcome && !cameraError && (
              <div key={`${reading.number}:${outcome}`} aria-hidden="true" className={`${styles.result} ${inReview ? "bg-amber-100 text-amber-950" : outcome === "repeat" ? "bg-sky-100 text-sky-950" : "bg-emerald-100 text-emerald-950"}`}>
                <ReadingIcon size={28} className="shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-lg leading-tight font-semibold">{outcome === "retry" ? "Okunamadı" : reading.student ?? "Öğrenci bulunamadı"}</p>
                  <p className="text-sm leading-tight">{reading.number}. form · {RESULT_TEXT[outcome] ?? reading.label}</p>
                </div>
              </div>
            )}
            {(!size || cameraError) && (
              <div className="absolute inset-0 grid place-content-center justify-items-center gap-2 px-6 text-center text-sm text-white">
                <Camera aria-hidden="true" size={24} />
                <p role={cameraError ? "alert" : "status"}>{cameraError || "Kamera açılıyor…"}</p>
              </div>
            )}
          </div>
          {size && !cameraError && <p className={styles.hint}>{frame.message}</p>}
        </div>

        <footer className={styles.controls}>
          <div className="flex min-w-0 items-start gap-2.5 border-b border-rule pb-2" role="status">
            <ReadingIcon aria-hidden="true" size={19} className={`mt-0.5 shrink-0 ${readingColor}`} />
            <div className="min-w-0 text-sm">
              <p className={`font-semibold ${readingColor}`}>
                {reading ? `${reading.number}. form · ${reading.label}` : retry ? `${retry}. form yeniden çekilecek` : hasSheets ? "Sıradaki formu yerleştirin" : "İlk formu yerleştirin"}
              </p>
              {reading?.student && <p className="break-words text-graphite">{reading.student}</p>}
              {reading?.detail && <p className="text-xs leading-snug text-lead">{reading.detail}</p>}
              {outcome && outcome !== "retry" && <p className="text-xs text-lead">{next}</p>}
            </div>
          </div>
          {captureError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{captureError}</p>}
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <label className="flex min-h-8 items-center gap-2 text-sm">
              <input type="checkbox" checked={auto} onChange={(event) => onAuto(event.target.checked)} /> Otomatik çek
            </label>
            {replacement && <button type="button" className="min-h-8 px-1 text-sm font-semibold underline underline-offset-4" onClick={onSkipRetry}>Sıradaki forma geç</button>}
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            {cameraError ? (
              <button type="button" className="btn-primary min-h-12" onClick={retryCamera}>Kamerayı yeniden aç</button>
            ) : (
              <button type="button" className="btn-primary min-h-12" onClick={takePhoto} disabled={!size || busy}>
                <Camera aria-hidden="true" size={20} />
                {taking ? "Çekiliyor…" : processing ? "Okunuyor…" : replacement ? "Tekrar çek" : "Formu okut"}
              </button>
            )}
            <input ref={fileInput} type="file" accept="image/*" multiple={!replacement} hidden onChange={(event) => {
              const files = Array.from(event.currentTarget.files ?? []);
              if (!files.length) return;
              onFiles(files, replacement);
              close(true);
            }} />
            <button type="button" className="btn-secondary min-h-12" disabled={busy} onClick={() => fileInput.current?.click()}>Dosya yükle</button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
