/** Optik formda basılan QR matrisleri. */
import QRCode from "qrcode";
import { encodeFormCode } from "./form-code";
import type { FormSpec } from "./layout";

export type QrMatrix = { size: number; data: number[] };

export function qrMatrix(text: string): QrMatrix {
  const m = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
  return { size: m.size, data: Array.from(m.data) };
}

export function examQr(spec: FormSpec) {
  if (!spec.examCode) return undefined;
  const mode = spec.personal ? "p" : spec.studentNumber === false ? "n" : "g";
  return qrMatrix(encodeFormCode(spec.examCode, mode));
}
