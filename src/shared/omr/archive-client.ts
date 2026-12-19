import type { FormSpec } from "./layout";
import type { ScanResult } from "./scan";

/**
 * Okutulan görüntüyü optik arşivine gönderir (okuyucu iyileştirmesi için, 90 gün). Arka planda çalışır: hata kullanıcıya
 * gösterilmez, okutma akışını yavaşlatmaz. Dönen kimlik, form kaydedilince son cevapları eklemek için kullanılır.
 */
const MAX_ORIGINAL = 12 * 1024 * 1024;
const ORIGINAL_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function archiveScan(input: {
  original: Blob;
  preview: Blob | null;
  context: string;
  fileName: string;
  spec: FormSpec;
  width?: number;
  height?: number;
  scan?: ScanResult;
  error?: string;
}): Promise<string | null> {
  // Asıl görüntü tercih edilir (ölçeklenmemiş); desteklenmeyen tür ya da çok büyükse okuyucunun gördüğü JPEG gönderilir.
  const image = ORIGINAL_TYPES.has(input.original.type) && input.original.size <= MAX_ORIGINAL ? input.original : input.preview;
  if (!image) return null;
  const body = new FormData();
  body.append("image", image);
  body.append("meta", JSON.stringify({
    context: input.context, fileName: input.fileName, spec: input.spec,
    width: input.width, height: input.height, scan: input.scan, error: input.error,
  }));
  try {
    const res = await fetch("/api/org/omr-archive", { method: "POST", body });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string };
    return data.id ?? null;
  } catch {
    return null;
  }
}

export async function labelArchivedScans(items: { id: string; studentNo: string; booklet: string; answers: number[][] }[]) {
  if (!items.length) return;
  await fetch("/api/org/omr-archive/labels", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ items }),
  }).catch(() => {});
}
