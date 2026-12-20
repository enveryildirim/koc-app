import { strFromU8, unzipSync, zipSync } from "fflate";
import readExcel, { readSheetNames } from "read-excel-file/node";
import { AppError, invalid, tooLarge } from "@/shared/errors";

const MB = 1024 * 1024;

/**
 * Yüklenen Excel'in adı verilen ilk sekmesini satır satır okur (en çok 10.000 veri satırı, 256 sütun).
 * Okumadan önce sıkıştırılmış içeriğin boyutu ve sekmelerin bildirdiği alan denetlenir.
 *
 * Dosya yalnız burada, boyutu sınırlanarak açılır: fflate her parçayı bildirdiği boyutta bir tampona açar (bildirilenden
 * uzun içerik kesilir) ve bildirilen boyutların toplamı 20 MB'ı geçemez. Excel okuyucusuna (read-excel-file) yüklenen
 * dosya değil, açılan parçalardan sıkıştırmasız yeniden kurulan arşiv verilir. Okuyucu arşivi kendi zip okuyucusuyla
 * (unzipper) çıktı sınırı olmadan açar; yüklenen baytlar ona verilirse, boyutunu küçük bildiren ya da yalnız yerel başlıkta
 * duran bir parça gigabaytlara açılıp sunucuyu düşürebilir.
 */
export async function readWorkbookSheet(bytes: Buffer, sheets: string[], missing: string) {
  try {
    let expanded = 0;
    const files = unzipSync(bytes, { filter: ({ name, originalSize }) => {
      expanded += originalSize;
      if (expanded > 20 * MB) throw tooLarge("Excel içeriği çok büyük.");
      return !name.endsWith("/");
    } });
    // Küçük XML dosyaları boş alanı çok büyük bildirirse Excel okuyucusu o alanı bellekte açar.
    for (const [name, file] of Object.entries(files)) {
      if (!/^xl\/worksheets\/[^/]+\.xml$/.test(name)) continue;
      const xml = strFromU8(file);
      const references = xml.matchAll(/<(?:[\w.-]+:)?(?:dimension|c)\b[^>]*\s(?:ref|r)=["'](?:[A-Z]+[0-9]+:)?([A-Z]+)([0-9]+)["']/g);
      for (const [, letters, row] of references) {
        const column = [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);
        if (Number(row) > 10001 || column > 256) throw tooLarge("Excel sekmesi en fazla 10.000 veri satırı ve 256 sütun içerebilir.");
      }
    }
    const bounded = Buffer.from(zipSync(files, { level: 0 }));
    const names = await readSheetNames(bounded);
    // Boş liste: ilk sekme (serbest biçimli listeler)
    const sheet = sheets.length ? sheets.find((name) => names.includes(name)) : names[0];
    if (!sheet) throw invalid(missing);
    return await readExcel(bounded, { sheet });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw invalid("Excel dosyası okunamadı. Geçerli bir .xlsx dosyası seçin.");
  }
}
