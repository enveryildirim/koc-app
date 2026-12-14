export const FORM_CODE_MARK: [number, number] = [14, 83];
export const FORM_CODE_MARK_SIZE = 4;
export const FORM_CODE_QR = { x: 130, y: 61, size: 25 };

export const WRONG_FORM = "Bu form seçili sınava veya güncel soru düzenine ait değil. Doğru sınavı açın ya da güncel formu yazdırın.";

type FormMode = "g" | "n" | "p";

export function encodeFormCode(examCode: string, mode: FormMode) {
  return `DT1:${examCode}:${mode}`;
}

export function decodeFormCode(value: string) {
  const match = /^DT1:([A-Za-z0-9_-]{16}):([gnp])$/.exec(value);
  return match ? { examCode: match[1], mode: match[2] as FormMode } : null;
}
