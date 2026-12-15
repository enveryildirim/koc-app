import { creditRecords, currentPeriodScope } from "@/modules/enrollment/server";
import { prisma } from "@/shared/db";
import { field, parse, z } from "@/shared/validation";
import { creditSummary, normalizeGraduation, type GraduationSettings } from "../credits";

const SETTING_KEY = "graduation";

export async function graduationSettings(ownerId: string): Promise<GraduationSettings> {
  const row = await prisma.setting.findUnique({ where: { ownerId_key: { ownerId, key: SETTING_KEY } } });
  try {
    return normalizeGraduation(row ? JSON.parse(row.value) : null);
  } catch {
    return normalizeGraduation(null);
  }
}

const GraduationInput = z.object({
  required: field.int(1, 400, "Mezuniyet kredisi 1–400 arasında olmalı."),
  termMax: field.int(1, 100, "Dönem kredi sınırı 1–100 arasında olmalı."),
});

/** Gövde: { required, termMax }. */
export async function saveGraduationSettings(ownerId: string, input: unknown): Promise<GraduationSettings> {
  const value = parse(GraduationInput, input);
  await prisma.setting.upsert({
    where: { ownerId_key: { ownerId, key: SETTING_KEY } },
    create: { ownerId, key: SETTING_KEY, value: JSON.stringify(value) },
    update: { value: JSON.stringify(value) },
  });
  return value;
}

/**
 * Öğrencilerin kredi ve mezuniyet durumu (dönem dersi olanlar). "Şu anki dönem" Hazırlık'takiyle aynıdır
 * (`currentPeriodScope`): o dönemin sonucu girilmemiş dersleri "bu dönem alıyor" sayılır.
 */
export async function creditOverview(ownerId: string, studentIds?: string[]) {
  const [records, settings, { scope }] = await Promise.all([creditRecords(ownerId, studentIds), graduationSettings(ownerId), currentPeriodScope(ownerId)]);
  const current = scope ? `${scope.academicYearId}:${scope.term}` : null;
  return {
    settings,
    students: records.map((r) => ({ id: r.id, name: r.name, studentNo: r.studentNo, summary: creditSummary(r, settings, current) })),
  };
}

export type CreditOverview = Awaited<ReturnType<typeof creditOverview>>;
