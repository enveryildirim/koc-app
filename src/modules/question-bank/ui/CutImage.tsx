import { useState } from "react";

/** Kesilmiş (görsel) soru; görsel okunamazsa boş kart yerine yer tutucu gösterilir. */
export default function CutImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <a href={src} target="_blank" rel="noreferrer" className="block flex-1 bg-white p-2" title="Büyük aç">
      {failed ? (
        <span className="flex h-full min-h-24 items-center justify-center rounded border border-dashed border-lead/40 text-xs text-lead">Metin yok · görsel açılamadı</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı route, next/image optimizasyonu kullanılmaz
        <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className="mx-auto max-h-72 w-auto object-contain" />
      )}
    </a>
  );
}
