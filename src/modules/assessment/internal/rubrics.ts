import { prisma } from "@/shared/db";
import { notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { COURSE_KIND_KEYS } from "@/modules/schedule";
import { parseCriteria } from "../index";

const CriterionInput = z
  .object(
    {
      name: z.string("Kriter adı boş olamaz.").trim().min(1, "Kriter adı boş olamaz."),
      max: z.unknown().optional().transform(Number),
    },
    "Kriter adı boş olamaz.",
  )
  .superRefine((c, ctx) => {
    if (!Number.isInteger(c.max) || c.max < 1 || c.max > 100) ctx.addIssue({ code: "custom", message: `“${c.name}” için en yüksek puan 1–100 arası tam sayı olmalı.` });
  });

/** Kriter listesi: 1–8 kriter, ad dolu, en yüksek puan 1–100 tam sayı. Önce sayı, sonra kriterler denetlenir. */
export const CriteriaInput = z
  .array(z.unknown(), "En az bir kriter girin.")
  .min(1, "En az bir kriter girin.")
  .max(8, "En fazla 8 kriter olabilir.")
  .pipe(z.array(CriterionInput));

const RubricInput = z.object({
  name: field.text(200, "Cetvel adı gerekli."),
  kind: field.optText(50).refine((k) => !k || COURSE_KIND_KEYS.includes(k), "Geçersiz ders türü."),
  criteria: CriteriaInput,
});

function parseRubric(input: unknown) {
  const r = parse(RubricInput, input);
  return { name: r.name, kind: r.kind, criteria: JSON.stringify(r.criteria) };
}

/** Kurumun puan cetvelleri (ada göre), kriterleri çözülmüş. */
export async function listRubrics(ownerId: string) {
  const list = await prisma.rubric.findMany({ where: { ownerId } });
  return list
    .map((r) => ({ id: r.id, name: r.name, kind: r.kind, criteria: parseCriteria(r.criteria) }))
    .sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

export async function createRubric(ownerId: string, input: unknown) {
  return prisma.rubric.create({ data: { ownerId, ...parseRubric(input) } });
}

export async function updateRubric(ownerId: string, id: string, input: unknown) {
  const r = await prisma.rubric.findFirst({ where: { id, ownerId } });
  if (!r) throw notFound();
  await prisma.rubric.update({ where: { id: r.id }, data: parseRubric(input) });
}

/** Cetveli siler. Açılmış değerlendirmeler kendi kopyalarını taşıdığı için etkilenmez. */
export async function deleteRubric(ownerId: string, id: string) {
  const r = await prisma.rubric.findFirst({ where: { id, ownerId } });
  if (!r) throw notFound();
  await prisma.rubric.delete({ where: { id: r.id } });
}
