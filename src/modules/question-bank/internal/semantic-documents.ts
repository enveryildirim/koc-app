import { createHash } from "node:crypto";
import { parseContent, stripEmphasis } from "../written";
import { SEMANTIC_DIMENSIONS } from "./semantic-model";

export const semanticDocumentFields = {
  id: true, subject: true, topic: true, text: true, content: true, transcript: true,
} as const;

type DocumentText = { subject: string; topic: string; text: string; content: string; transcript: string };

/** Kök ve öğretmen onaylı metni kullan. Kaynak notu, cevap ve öğrenci bilgisi arama modeline girmez. */
export function semanticDocument(row: DocumentText) {
  const parsed = parseContent(row.content) ?? parseContent(row.transcript);
  const stem = stripEmphasis(parsed?.stem || row.text).replace(/\s+/g, " ").trim();
  if (!stem) return null;
  const text = [stem.slice(0, 1000), row.subject, row.topic].filter(Boolean).join(" · ");
  return { text, hash: createHash("sha256").update(text).digest("hex") };
}

export function packQuestionVector(vector: Float32Array) {
  const bytes = new Uint8Array(vector.byteLength);
  const writer = new DataView(bytes.buffer);
  for (let i = 0; i < vector.length; i++) writer.setFloat32(i * Float32Array.BYTES_PER_ELEMENT, vector[i], true);
  return bytes;
}

/** Veritabanında saklanan Float32 dizisi ve normlanmış sorgu arasındaki kosinüs puanı. */
export function questionVectorScore(query: Float32Array, vector: Uint8Array) {
  if (query.length !== SEMANTIC_DIMENSIONS || vector.byteLength !== query.length * Float32Array.BYTES_PER_ELEMENT) return -1;
  const view = new DataView(vector.buffer, vector.byteOffset, vector.byteLength);
  let score = 0;
  for (let i = 0; i < query.length; i++) score += query[i] * view.getFloat32(i * Float32Array.BYTES_PER_ELEMENT, true);
  return Number.isFinite(score) ? score : -1;
}
