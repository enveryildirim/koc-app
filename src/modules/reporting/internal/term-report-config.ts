import { findAcademicTerm } from "@/modules/enrollment/server";
import { prisma } from "@/shared/db";
import { invalid, notFound, tooLarge } from "@/shared/errors";
import { getFile, putFile, removeFiles, sniff } from "@/shared/storage";
import { field, parse, z } from "@/shared/validation";
import {
  EVALUATION_LIMITS,
  REPORT_ACCENT_KEYS,
  REPORT_BLOCKS,
  REPORT_THEMES,
  normalizeEvaluationForm,
  normalizeReportDesign,
  normalizeTermSelection,
  type EvaluationFormConfig,
  type ReportCardDesign,
  type TermReportSelection,
} from "../term-report";

const FORM_KEY = "termReportForm";
const DESIGN_KEY = "termReportDesign";
const termKey = (termId: string) => `termReportTerm:${termId}`;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

async function readSettingJson(ownerId: string, key: string): Promise<unknown> {
  const row = await prisma.setting.findUnique({ where: { ownerId_key: { ownerId, key } }, select: { value: true } });
  if (!row) return null;
  try { return JSON.parse(row.value); } catch { return null; }
}

async function writeSettingJson(ownerId: string, key: string, value: unknown) {
  await prisma.setting.upsert({
    where: { ownerId_key: { ownerId, key } },
    create: { ownerId, key, value: JSON.stringify(value) },
    update: { value: JSON.stringify(value) },
  });
}

/* ==================== Değerlendirme Formu Ayarı ==================== */

const SafeKey = z.string().trim().regex(/^[A-Za-z0-9_-]{1,48}$/, "Geçersiz alan anahtarı.");

const EvaluationFormInput = z.object({
  criteria: z.array(z.object({
    id: SafeKey,
    label: field.text(EVALUATION_LIMITS.maxLabel, "Kriter adı gerekli."),
  })).max(EVALUATION_LIMITS.maxCriteria, `En çok ${EVALUATION_LIMITS.maxCriteria} kriter eklenebilir.`),
  scale: z.object({
    VERY_GOOD: field.text(EVALUATION_LIMITS.maxScaleLabel, "Basamak adı gerekli."),
    GOOD: field.text(EVALUATION_LIMITS.maxScaleLabel, "Basamak adı gerekli."),
    FAIR: field.text(EVALUATION_LIMITS.maxScaleLabel, "Basamak adı gerekli."),
    POOR: field.text(EVALUATION_LIMITS.maxScaleLabel, "Basamak adı gerekli."),
  }).optional(),
  extraFields: z.array(z.object({
    id: SafeKey,
    label: field.text(EVALUATION_LIMITS.maxLabel, "Alan adı gerekli."),
    scope: z.enum(["student", "class"]),
  })).max(EVALUATION_LIMITS.maxExtraFields, `En çok ${EVALUATION_LIMITS.maxExtraFields} ek alan eklenebilir.`).default([]),
});

export async function evaluationFormConfig(ownerId: string): Promise<EvaluationFormConfig> {
  return normalizeEvaluationForm(await readSettingJson(ownerId, FORM_KEY));
}

export async function saveEvaluationFormConfig(ownerId: string, input: unknown): Promise<EvaluationFormConfig> {
  const parsed = parse(EvaluationFormInput, input);
  const cIds = new Set(parsed.criteria.map((c) => c.id));
  if (cIds.size !== parsed.criteria.length) throw invalid("Kriter kimlikleri benzersiz olmalı.");
  const eIds = new Set(parsed.extraFields.map((e) => e.id));
  if (eIds.size !== parsed.extraFields.length) throw invalid("Ek alan kimlikleri benzersiz olmalı.");
  const normalized = normalizeEvaluationForm(parsed);
  await writeSettingJson(ownerId, FORM_KEY, normalized);
  return normalized;
}

/* ==================== Karne Tasarımı ve Logo ==================== */

const ReportDesignInput = z.object({
  theme: z.enum(REPORT_THEMES, "Geçersiz kalıp."),
  accent: z.enum(REPORT_ACCENT_KEYS as [typeof REPORT_ACCENT_KEYS[number], ...(typeof REPORT_ACCENT_KEYS[number])[]], "Geçersiz renk."),
  title: field.optText(100),
  subtitle: field.optText(120),
  intro: field.optText(300),
  blocks: z.array(z.enum(REPORT_BLOCKS)).max(REPORT_BLOCKS.length),
  writtenMode: z.enum(["individual", "course"]),
  showInstitutionAvg: z.boolean(),
  signatures: z.array(field.text(40, "İmza etiketi boş olamaz.")).min(1, "En az bir imza satırı gerekli.").max(4, "En çok 4 imza satırı olabilir."),
});

export async function termReportDesign(ownerId: string): Promise<ReportCardDesign> {
  return normalizeReportDesign(await readSettingJson(ownerId, DESIGN_KEY));
}

/** logoKey yalnızca logo yükleme/silme ile değişir; bu fonksiyon mevcut logoKey'i korur. */
export async function saveTermReportDesign(ownerId: string, input: unknown): Promise<ReportCardDesign> {
  const parsed = parse(ReportDesignInput, input);
  const current = await termReportDesign(ownerId);
  const next = normalizeReportDesign({ ...parsed, logoKey: current.logoKey });
  await writeSettingJson(ownerId, DESIGN_KEY, next);
  return next;
}

/** Birim logosu yükler (PNG / JPG / WEBP, en çok 2 MB). Eski logo varsa silinir. */
export async function uploadTermReportLogo(ownerId: string, file: File): Promise<{ logoKey: string }> {
  if (file.size === 0) throw invalid("Logo dosyası boş.");
  if (file.size > MAX_LOGO_BYTES) throw tooLarge("Logo dosyası en fazla 2 MB olabilir.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (kind !== "png" && kind !== "jpg" && kind !== "webp") {
    throw invalid("Logo PNG, JPG ya da WEBP görseli olmalı.");
  }
  const current = await termReportDesign(ownerId);
  const logoKey = await putFile(ownerId, kind, bytes);
  try {
    await writeSettingJson(ownerId, DESIGN_KEY, { ...current, logoKey });
  } catch (err) {
    await removeFiles(ownerId, [logoKey]);
    throw err;
  }
  if (current.logoKey && current.logoKey !== logoKey) {
    await removeFiles(ownerId, [current.logoKey]);
  }
  return { logoKey };
}

export async function removeTermReportLogo(ownerId: string): Promise<{ removed: boolean }> {
  const current = await termReportDesign(ownerId);
  if (!current.logoKey) return { removed: false };
  await writeSettingJson(ownerId, DESIGN_KEY, { ...current, logoKey: "" });
  await removeFiles(ownerId, [current.logoKey]);
  return { removed: true };
}

/** Yalnızca birimin güncel karne logosuysa dosyayı döner; başka depo anahtarları reddedilir. */
export async function readTermReportLogo(ownerId: string, key: string) {
  const current = await termReportDesign(ownerId);
  if (!current.logoKey || current.logoKey !== key) throw notFound("Logo bulunamadı.");
  const file = await getFile(ownerId, key);
  if (!file) throw notFound("Logo bulunamadı.");
  return file;
}

/* ==================== Dönemlik İçerik Seçimi ==================== */

const SelectionInput = z.object({
  termId: field.id("Dönem seçin."),
  examIds: z.array(z.string().trim().min(1).max(120)).max(100).nullable().optional(),
  assessmentTitles: z.array(z.string().trim().min(1).max(120)).max(100).nullable().optional(),
  commentKeys: z.array(z.string().trim().min(1).max(120)).max(50).nullable().optional(),
  classExtrasPatch: z.object({
    classroomId: field.id("Sınıf seçin."),
    values: z.record(SafeKey, z.string().trim().max(500)),
  }).optional(),
});

export async function termReportSelection(ownerId: string, termId: string): Promise<TermReportSelection> {
  return normalizeTermSelection(await readSettingJson(ownerId, termKey(termId)));
}

/** Dönemlik içerik seçimini kısmen veya tamamen günceller. */
export async function saveTermReportSelection(ownerId: string, input: unknown): Promise<TermReportSelection> {
  const parsed = parse(SelectionInput, input);
  const term = await findAcademicTerm(ownerId, parsed.termId);
  if (!term) throw notFound("Dönem bulunamadı.");
  const current = await termReportSelection(ownerId, term.id);
  const nextClassExtras = { ...current.classExtras };
  if (parsed.classExtrasPatch) {
    const cls = await prisma.classroom.findFirst({ where: { id: parsed.classExtrasPatch.classroomId, ownerId }, select: { id: true } });
    if (!cls) throw notFound("Sınıf bulunamadı.");
    const merged: Record<string, string> = { ...(nextClassExtras[cls.id] ?? {}) };
    for (const [k, v] of Object.entries(parsed.classExtrasPatch.values)) {
      if (v) merged[k] = v;
      else delete merged[k];
    }
    if (Object.keys(merged).length > 0) nextClassExtras[cls.id] = merged;
    else delete nextClassExtras[cls.id];
  }
  const next = normalizeTermSelection({
    examIds: parsed.examIds !== undefined ? parsed.examIds : current.examIds,
    assessmentTitles: parsed.assessmentTitles !== undefined ? parsed.assessmentTitles : current.assessmentTitles,
    commentKeys: parsed.commentKeys !== undefined ? parsed.commentKeys : current.commentKeys,
    classExtras: nextClassExtras,
  });
  await writeSettingJson(ownerId, termKey(term.id), next);
  return next;
}
