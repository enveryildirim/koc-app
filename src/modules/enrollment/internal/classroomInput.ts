import { field, parse, z } from "@/shared/validation";

const MentorInput = z.object({ mentorId: field.optId().optional() });

/**
 * Sınıf güncelleme gövdesindeki etüt mesulü alanı: gönderilmemişse `undefined`, boş/`null` ise `null`.
 * Rol denetimi öğretmenler (schedule) modülünde olduğu için atama öncesinde çağıran yapar.
 */
export function parseMentorInput(input: unknown): string | null | undefined {
  return parse(MentorInput, input ?? {}).mentorId;
}
