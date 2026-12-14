export const STUDENT_NO_DIGITS = 12;
export const MAX_STUDENT_NO = 10 ** STUDENT_NO_DIGITS - 1;
export const STUDENT_NO_ERROR = `Öğrenci numarası 1–${STUDENT_NO_DIGITS} haneli bir sayı olmalı.`;

export function isStudentNo(value: string) {
  return value.length > 0 && value.length <= STUDENT_NO_DIGITS && /^\d+$/.test(value);
}
