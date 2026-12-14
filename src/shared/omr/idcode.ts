import { isStudentNo } from "@/shared/student-number";

/** Eski şerit: 20 bit numara + 4 bit sürüm + 8 bit sağlama. */
export const LEGACY_ID_BITS = 32;
/** Yeni şerit: 41 bit numara (baştaki sıfırları koruyan ön ekle) + 4 bit sürüm + 8 bit sağlama. */
export const ID_BITS = 53;
type StripLength = typeof LEGACY_ID_BITS | typeof ID_BITS;
const LEGACY_MAX_NO = (1 << 20) - 1;

function crc8(bytes: number[]) {
  let c = 0;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = c & 0x80 ? ((c << 1) ^ 0x07) & 0xff : (c << 1) & 0xff;
  }
  return c ^ 0xa5;
}

function checksum(payload: number, length: StripLength) {
  const size = length === LEGACY_ID_BITS ? 3 : 6;
  const bytes = Array.from({ length: size }, (_, i) => Math.floor(payload / 256 ** (size - 1 - i)) % 256);
  return crc8(bytes);
}

export function encodeStudentId(studentNo: string, length: StripLength = ID_BITS): boolean[] {
  const digits = studentNo.replace(/\D/g, "") || "0";
  const legacy = length === LEGACY_ID_BITS;
  if (!isStudentNo(digits) || (legacy && Number(digits) > LEGACY_MAX_NO)) {
    throw new Error(`Öğrenci numarası kimlik şeridine sığmıyor: ${studentNo}`);
  }
  // 1 ön eki baştaki sıfırları korur. 53 bitlik değer JS güvenli tamsayı aralığındadır.
  const value = Number(legacy ? digits : `1${digits}`);
  const payload = value * 16 + (legacy ? 1 : 2);
  const word = payload * 256 + checksum(payload, length);
  return Array.from({ length }, (_, i) => Math.floor(word / 2 ** (length - 1 - i)) % 2 === 1);
}

/** Okunan bitlerden öğrenci numarası; sağlama ya da sürüm tutmazsa null. */
export function decodeStudentId(bits: boolean[]): string | null {
  const length = bits.length;
  if (length !== ID_BITS && length !== LEGACY_ID_BITS) return null;
  let word = 0;
  for (const b of bits) word = word * 2 + (b ? 1 : 0);
  const payload = Math.floor(word / 256);
  const check = word % 256;
  const legacy = length === LEGACY_ID_BITS;
  if (checksum(payload, length) !== check || payload % 16 !== (legacy ? 1 : 2)) return null;
  const value = String(Math.floor(payload / 16));
  if (legacy) return value;
  const digits = value.slice(1);
  return value.startsWith("1") && isStudentNo(digits) ? digits : null;
}
