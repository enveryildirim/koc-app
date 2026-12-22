/** Araç çağrısındaki tek bir metnin üst sınırı; soru alanları en çok 4.000 karakter saklanır. */
export const MAX_TOOL_TEXT = 20_000;

/**
 * İletide sınırı aşan metin var mı. Görsel verisi (`image.base64`) hariç: onun boyutu ayrıca denetlenir.
 * Uzun metin, metin karşılaştırma ve temizleme işlerinde bütün birimlerin kullandığı sunucuyu oyalayabilir.
 */
export function hasLongText(message: unknown) {
  const stack: unknown[] = [message];
  while (stack.length) {
    const v = stack.pop();
    if (typeof v === "string") {
      if (v.length > MAX_TOOL_TEXT) return true;
    } else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) if (k !== "base64" || typeof x !== "string") stack.push(x);
    }
  }
  return false;
}
