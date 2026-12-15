import { strFromU8, unzipSync } from "fflate";
import readExcel, { readSheetNames } from "read-excel-file/node";
import { AppError, invalid, tooLarge } from "@/shared/errors";

const MB = 1024 * 1024;

/**
 * Yüklenen Excel'in adı verilen ilk sekmesini satır satır okur (en çok 10.000 veri satırı, 256 sütun).
 * Okumadan önce sıkıştırılmış içeriğin boyutu ve sekmelerin bildirdiği alan denetlenir.
 */
export async function readWorkbookSheet(bytes: Buffer, sheets: string[], missing: string) {
  try {
    let expanded = 0;
    const files = unzipSync(bytes, { filter: ({ name, originalSize }) => {
      expanded += originalSize;
      if (expanded > 20 * MB) throw tooLarge("Excel içeriği çok büyük.");
      return /^xl\/worksheets\/[^/]+\.xml$/.test(name);
    } });
    // Küçük XML dosyaları boş alanı çok büyük bildirirse Excel okuyucusu o alanı bellekte açar.
    for (const file of Object.values(files)) {
      const xml = strFromU8(file);
      const references = xml.matchAll(/<(?:[\w.-]+:)?(?:dimension|c)\b[^>]*\s(?:ref|r)=["'](?:[A-Z]+[0-9]+:)?([A-Z]+)([0-9]+)["']/g);
      for (const [, letters, row] of references) {
        const column = [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);
        if (Number(row) > 10001 || column > 256) throw tooLarge("Excel sekmesi en fazla 10.000 veri satırı ve 256 sütun içerebilir.");
      }
    }
    const names = await readSheetNames(bytes);
    const sheet = sheets.find((name) => names.includes(name));
    if (!sheet) throw invalid(missing);
    return await readExcel(bytes, { sheet });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw invalid("Excel dosyası okunamadı. Geçerli bir .xlsx dosyası seçin.");
  }
}
