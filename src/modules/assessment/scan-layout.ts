/** Okutulabilir cetvelin A4 üzerindeki konumları (mm). Baskı ve okuyucu aynı düzeni kullanır. */
export const ASSESSMENT_SCAN_PREFIX = "DT-PUAN1:";
export const SCAN_PAGE_ROWS = 22;
export const SCAN_TABLE_X = 20;
export const SCAN_TABLE_W = 170;
export const SCAN_TABLE_Y = 51;
export const SCAN_HEADER_H = 16;
export const SCAN_ROW_H = 9;
export const SCAN_QR = { x: 157, y: 16, size: 32 };

export type ScanStudent = { id: string; no: string; name: string; saved: boolean };
export type AssessmentScanPage = { code: string; students: ScanStudent[] };
export type ScanBounds = { x: number; y: number; width: number; height: number };

export function scanColumns(criteria: { name: string; max: number }[]) {
  const number = { title: "No", x: SCAN_TABLE_X, width: 13 };
  const name = { title: "Ad soyad", x: number.x + number.width, width: 43 };
  const absent = { title: "G", x: name.x + name.width, width: 10 };
  const start = absent.x + absent.width;
  const width = (SCAN_TABLE_X + SCAN_TABLE_W - start) / Math.max(1, criteria.length);
  return { number, name, absent, scores: criteria.map((criterion, i) => ({
    title: criterion.name, max: criterion.max, digits: String(Math.floor(criterion.max)).length, x: start + i * width, width,
  })) };
}

export const scanRowY = (row: number) => SCAN_TABLE_Y + SCAN_HEADER_H + row * SCAN_ROW_H;
