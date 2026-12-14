"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { locatePage } from "./page-geometry";
import { MAX_PHOTO_DIM, photoQualityHint } from "./photo-quality";

const FRAME_HINT = "Kâğıdı düz tutun ve dört siyah köşe karesini kadraja alın.";

export default function ScanCamera({ onCapture, retry, onCancelRetry, fileAction }: { onCapture: (image: Blob, retry?: number) => void; retry?: number; onCancelRetry: () => void; fileAction: ReactNode }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const request = useRef(0);
  const capturing = useRef(false);
  const [camera, setCamera] = useState<"closed" | "opening" | "open">("closed");
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);
  const [error, setError] = useState("");
  const [hint, setHint] = useState(FRAME_HINT);

  useEffect(() => () => {
    request.current++;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }, []);

  useEffect(() => {
    const source = video.current;
    if (camera !== "open" || !ready || !source) return;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    let previous = "";

    function inspectFrame() {
      if (!source || !context || !source.videoWidth || !source.videoHeight || capturing.current) return;
      const max = Math.max(source.videoWidth, source.videoHeight);
      const shrink = Math.min(1, 480 / max);
      const width = Math.round(source.videoWidth * shrink);
      const height = Math.round(source.videoHeight * shrink);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      let next = FRAME_HINT;
      try {
        context.drawImage(source, 0, 0, width, height);
        const image = context.getImageData(0, 0, width, height);
        const page = locatePage(image);
        next = photoQualityHint(image, page, 2 * Math.max(width, height) / Math.min(max, MAX_PHOTO_DIM)) ?? "Dört köşe görünür. Formu okutabilirsiniz.";
      } catch {
        // Kamera oynatmaya devam ederken köşeler yer değiştirebilir.
      }
      if (next === previous) setHint(next);
      previous = next;
    }

    const interval = window.setInterval(inspectFrame, 450);
    return () => window.clearInterval(interval);
  }, [camera, ready]);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Kamera bu adreste kullanılamıyor. HTTPS üzerinden açın veya Dosya yükle’yi kullanın.");
      return;
    }
    const attempt = ++request.current;
    setError("");
    setHint(FRAME_HINT);
    setCamera("opening");
    try {
      const next = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (request.current !== attempt || !video.current) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = next;
      const track = next.getVideoTracks()[0];
      track?.addEventListener("ended", () => {
        if (stream.current !== next) return;
        stop();
        setError("Kamera bağlantısı kesildi. Kamerayı yeniden açın.");
      }, { once: true });
      video.current.srcObject = next;
      setCamera("open");
    } catch (failure) {
      if (request.current !== attempt) return;
      stop();
      setError(failure instanceof DOMException && failure.name === "NotAllowedError"
        ? "Kamera izni verilmedi. Tarayıcıdan izin verin veya bir dosya yükleyin."
        : "Kamera açılamadı. Kameranın bağlı olduğunu ve başka bir uygulamada açık olmadığını kontrol edin.");
    }
  }

  function stop() {
    request.current++;
    const current = stream.current;
    stream.current = null;
    current?.getTracks().forEach((track) => track.stop());
    if (video.current) video.current.srcObject = null;
    setReady(false);
    setCamera("closed");
  }

  function takePhoto() {
    const source = video.current;
    if (!source?.videoWidth || !stream.current || capturing.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = source.videoWidth;
    canvas.height = source.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return setError("Görüntü alınamadı. Kamerayı yeniden açın.");
    setError("");
    capturing.current = true;
    setTaking(true);
    ctx.drawImage(source, 0, 0);
    const attempt = request.current;
    canvas.toBlob((image) => {
      capturing.current = false;
      if (!video.current) return;
      setTaking(false);
      if (attempt !== request.current) return;
      if (image) onCapture(image, retry);
      else setError("Görüntü alınamadı. Formu tekrar çekin.");
    }, "image/jpeg", 0.94);
  }

  return (
    <div id="optik-kamera" className="scroll-mt-16">
      <div className="flex flex-wrap items-center gap-2">
        {camera === "closed" ? <button type="button" className="btn-primary" onClick={start}>Seri okutmayı başlat</button> : (
          <>
            <button type="button" className="btn-primary" onClick={takePhoto} disabled={!ready || taking}>{taking ? "Görüntü alınıyor…" : camera === "opening" ? "Kamera açılıyor…" : retry ? `${retry}. formu tekrar okut` : "Bu formu okut"}</button>
            <button type="button" className="btn-secondary" onClick={stop}>Kamerayı kapat</button>
          </>
        )}
        {fileAction}
        {retry && <button type="button" className="btn-secondary" onClick={onCancelRetry}>Tekrar çekmeyi iptal et</button>}
      </div>
      {retry && <p className="mt-2 text-sm text-lead">{retry}. form için kameradan yeni görüntü alın veya bir görüntü yükleyin.</p>}
      <div className={`relative mt-3 overflow-hidden rounded-md bg-black ${camera === "open" ? "" : "hidden"}`}>
        <video ref={video} autoPlay playsInline muted onLoadedData={() => setReady(true)} aria-label="Canlı form görüntüsü" className="mx-auto block max-h-[58dvh] max-w-full" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-[10%] left-1/2 h-[80%] max-w-[75%] -translate-x-1/2 aspect-[210/297]">
          <div className="absolute left-0 top-0 size-5 border-l-2 border-t-2 border-white" />
          <div className="absolute right-0 top-0 size-5 border-r-2 border-t-2 border-white" />
          <div className="absolute bottom-0 left-0 size-5 border-b-2 border-l-2 border-white" />
          <div className="absolute bottom-0 right-0 size-5 border-b-2 border-r-2 border-white" />
        </div>
      </div>
      {camera === "open" && <p className="mt-2 text-xs text-lead" aria-live="polite">{hint}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
    </div>
  );
}
