import { api } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { relinkPlans } from "@/modules/planning/server";
import { tidyBank } from "@/modules/question-bank/server";
import { deleteCurriculumSet, saveCurriculumSet } from "@/modules/curriculum/server";

/** Bir setin tamamını kaydet: { subject, grade, rows: [{ unit, topic, code, outcome, weeks }] } */
export const PUT = api(async (req) => {
  const b = await req.json();
  const ownerId = await ownerOrThrow();
  const r = await saveCurriculumSet(ownerId, b.subject, b.grade, b.rows);
  for (const s of r.subjects) await relinkPlans(ownerId, s);
  // Soruların kazanım bağları da yeni konulara göre tazelenir
  await tidyBank(ownerId);
  return r;
});

/** Seti sil: `?subject=…&grade=…` (DELETE gövde taşımaz) */
export const DELETE = api(async (req) => {
  const q = new URL(req.url).searchParams;
  const ownerId = await ownerOrThrow();
  const r = await deleteCurriculumSet(ownerId, q.get("subject") ?? "", q.get("grade") ?? "");
  // Silinen konulara bağlı soruların kazanım bağı boşalır
  await tidyBank(ownerId);
  return r;
});
