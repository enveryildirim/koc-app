import { prisma } from "@/shared/db";
import { ymd } from "@/shared/date";
import { invalid, notFound } from "@/shared/errors";
import { getFile, putFile, removeFiles, sniff, type FileKind } from "@/shared/storage";
import { parse, z } from "@/shared/validation";
import { adminOrThrow, institutionName } from "@/modules/identity/server";
import { exportCatalogPackage, importCatalogPackage } from "@/modules/catalog/server";
import { exportCurriculumPackage, importCurriculumPackage } from "@/modules/curriculum/server";
import { exportQuestionPackage, importQuestionPackage } from "@/modules/question-bank/server";
import { classYearChoices, exportClassesPackage, importClassesPackage } from "@/modules/enrollment/server";
import { exportCoursesPackage, importCoursesPackage } from "@/modules/schedule/server";
import { exportHolidaysPackage, exportPlansPackage, importHolidaysPackage, importPlansPackage } from "@/modules/planning/server";
import { exportRubricsPackage, importRubricsPackage } from "@/modules/assessment/server";
import { TRANSFER_FORMAT, type TransferReport, type TransferRow } from "../index";
import { isTransferTemplate, templateCatalog, TRANSFER_TEMPLATES, type TransferTemplateKey } from "../templates";
import { buildPackage, readPackage, type Manifest, type PartName, type ReadPackage } from "./package";

/**
 * Kurum taşıma. Yalnızca platform yöneticisi.
 * - Dışa aktarma: ders / düzey kataloğu + seçilen parçalar + dosyaları tek zip.
 * - Hazır şablon: uygulamayla gelen ders / düzey kataloğu, paketle aynı yoldan eklenir (templates.ts).
 * - İçe aktarma: paketteki kayıtlar hedef kuruma **eklenir**; hedefte aynısı olan atlanır, hiçbir kayıt silinmez ya da değişmez.
 *   Her kayıt yeni kimlik alır: aynı paket birçok kuruma (şablon) ya da aynı kuruma ikinci kez (bir şey eklenmez) yüklenebilir.
 *   Önizleme aynı işlemi bir veritabanı işleminde çalıştırıp geri alır: sayılar uygulamadakiyle birebir aynıdır.
 */

/** Veritabanına uygulanmış son migration: paket yalnızca aynı şemadaki ortama yüklenir. */
async function schemaVersion() {
  try {
    const rows = await prisma.$queryRaw<{ name: string }[]>`
      SELECT migration_name AS name FROM _prisma_migrations
      WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name DESC LIMIT 1`;
    return rows[0]?.name ?? "";
  } catch {
    return "";
  }
}

async function institutionOrThrow(id: string) {
  const name = await institutionName(id);
  if (!name) throw notFound("Kurum bulunamadı.");
  return name;
}

const flag = z.preprocess((v) => v === true || v === "1" || v === "true" || v === "on", z.boolean());
const ExportInput = z.object({
  curriculum: flag, questions: flag, archived: flag, sources: flag, holidays: flag, classes: flag, plans: flag, rubrics: flag,
});

/**
 * Girdi: { curriculum, questions, archived, sources, holidays, classes, plans, rubrics } (sorgu parametreleri: "1" = seçili).
 * plans yalnızca classes ile (plan sınıfa bağlıdır).
 */
export async function exportInstitution(institutionId: string, input: unknown) {
  await adminOrThrow();
  const opts = parse(ExportInput, input);
  const name = await institutionOrThrow(institutionId);
  const parts: Partial<Record<PartName, unknown>> = { catalog: await exportCatalogPackage(institutionId) };
  if (opts.curriculum) parts.curriculum = await exportCurriculumPackage(institutionId);
  const files = new Map<string, Uint8Array>();
  if (opts.questions) {
    const q = await exportQuestionPackage(institutionId, { archived: opts.archived, sources: opts.sources });
    parts.questions = q.data;
    // Diskte bulunamayan dosya pakete girmez; içe aktarmada görseli olmayan görselli soru atlanır ve raporda gösterilir
    for (const key of q.files) {
      const f = await getFile(institutionId, key);
      if (f) files.set(key, f.data);
    }
  }
  if (opts.holidays) parts.holidays = await exportHolidaysPackage(institutionId);
  if (opts.classes) {
    const classes = await exportClassesPackage(institutionId);
    const ids = classes.classrooms.map((c) => c.id);
    parts.classes = { ...classes, ...(await exportCoursesPackage(institutionId, ids)) };
    if (opts.plans) parts.plans = await exportPlansPackage(institutionId, ids, classes.year?.year ?? null);
  }
  if (opts.rubrics) parts.rubrics = await exportRubricsPackage(institutionId);
  const manifest: Manifest = {
    app: "derstakip",
    format: TRANSFER_FORMAT,
    schema: await schemaVersion(),
    exportedAt: new Date().toISOString(),
    institution: name,
    parts: Object.keys(parts) as PartName[],
  };
  const slug = name.toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "kurum";
  return { filename: `derstakip-${slug}-${ymd().replace(/-/g, "")}.zip`, bytes: buildPackage(manifest, parts, files) };
}

const ImportInput = z.object({ apply: flag, yearId: z.string().max(64).nullish().transform((v) => v || undefined) });

/** Önizlemede işlem sonunda bu fırlatılır: veritabanı işlemi geri alınır, rapor döner. */
class Preview {
  constructor(readonly report: TransferReport) {}
}

/** Girdi: { apply, yearId? } (apply false: önizleme; yearId: sınıfların ekleneceği yıl, yoksa varsayılan seçim). bytes: yüklenen paket. */
export async function importInstitution(institutionId: string, bytes: Uint8Array, input: unknown): Promise<TransferReport> {
  await adminOrThrow();
  const { apply, yearId } = parse(ImportInput, input);
  await institutionOrThrow(institutionId);
  const pkg = readPackage(bytes);
  const here = await schemaVersion();
  if (pkg.manifest.schema !== here)
    throw invalid("Paket bu ortamdan farklı bir uygulama sürümünde hazırlanmış. İki ortamı aynı sürüme getirip paketi yeniden alın.");
  return applyPackage(institutionId, pkg, apply, yearId);
}

const TemplateInput = z.object({
  template: z.string().refine(isTransferTemplate, "Bilinmeyen şablon."),
  apply: flag,
});

/**
 * Hazır şablon (ders ve düzey kataloğu) birime eklenir. Girdi: { template, apply } (apply false: önizleme).
 * Paketle aynı yol: hedefte olan atlanır, hiçbir kayıt silinmez ya da değişmez.
 */
export async function importTemplate(institutionId: string, input: unknown): Promise<TransferReport> {
  await adminOrThrow();
  const { template, apply } = parse(TemplateInput, input);
  await institutionOrThrow(institutionId);
  const key = template as TransferTemplateKey;
  const manifest: Manifest = {
    app: "derstakip", format: TRANSFER_FORMAT, schema: await schemaVersion(), exportedAt: new Date().toISOString(),
    institution: `Hazır şablon: ${TRANSFER_TEMPLATES[key].name}`, parts: ["catalog"],
  };
  return applyPackage(institutionId, { manifest, parts: { catalog: templateCatalog(key) }, files: new Map() }, apply);
}

async function applyPackage(institutionId: string, pkg: ReadPackage, apply: boolean, yearId?: string): Promise<TransferReport> {
  // Dosyalar veritabanı işleminden önce yeni anahtarlarla yazılır (önizlemede yazılmaz); kullanılmayanlar ve hata olursa hepsi silinir
  const fileKeys = new Map<string, string>();
  const written: string[] = [];
  try {
    for (const [key, data] of pkg.files) {
      if (!apply) {
        fileKeys.set(key, key);
        continue;
      }
      const k = await putFile(institutionId, sniff(data) as FileKind, data);
      written.push(k);
      fileKeys.set(key, k);
    }
  } catch (e) {
    await removeFiles(institutionId, written);
    throw e;
  }

  try {
    const { report, usedKeys } = await prisma.$transaction(async (tx) => {
      const rows: TransferRow[] = [];
      const catalog = await importCatalogPackage(institutionId, pkg.parts.catalog ?? { subjects: [], levels: [] }, tx);
      rows.push({ label: "Dersler", ...catalog.subjects }, { label: "Düzeyler", ...catalog.levels });
      let topicIds = new Map<string, string>();
      if (pkg.parts.curriculum !== undefined) {
        const c = await importCurriculumPackage(institutionId, pkg.parts.curriculum, tx);
        topicIds = c.topicIds;
        rows.push({ label: "Müfredat konuları", created: c.created, skipped: c.skipped });
      }
      let usedKeys = new Set<string>();
      if (pkg.parts.questions !== undefined) {
        const q = await importQuestionPackage(institutionId, pkg.parts.questions, { topicIds, fileKeys }, tx);
        usedKeys = q.usedKeys;
        rows.push({
          label: "Sorular", created: q.created, skipped: q.skipped,
          ...(q.missing ? { note: `${q.missing} sorunun görseli pakette yok, alınmadı.` } : {}),
        });
        if (q.sources.created || q.sources.skipped) rows.push({ label: "Kaynak dosyaları", ...q.sources });
      }
      // Tatiller planlardan önce: planların haftaları hedefteki tatillere göre dağıtılır
      if (pkg.parts.holidays !== undefined) {
        const h = await importHolidaysPackage(institutionId, pkg.parts.holidays, tx);
        rows.push({ label: "Tatiller", created: h.created, skipped: h.skipped });
      }
      let years: TransferReport["years"];
      if (pkg.parts.classes !== undefined) {
        const choice = await classYearChoices(institutionId, pkg.parts.classes, tx);
        years = { options: choice.options, selected: yearId ?? choice.selected };
        const c = await importClassesPackage(institutionId, pkg.parts.classes, years.selected, tx);
        if (c.yearCreated) rows.push({ label: `Eğitim yılı ${c.yearCreated}`, created: 1, skipped: 0 });
        rows.push({ label: "Sınıflar", created: c.created, skipped: c.skipped });
        const k = await importCoursesPackage(institutionId, pkg.parts.classes, c.classroomIds, tx);
        rows.push({ label: "Sınıf dersleri", created: k.created, skipped: k.skipped });
        if (pkg.parts.plans !== undefined) {
          const p = await importPlansPackage(institutionId, pkg.parts.plans, { classroomIds: c.classroomIds, topicIds }, tx);
          rows.push({
            label: "Yıllık planlar", created: p.created, skipped: p.skipped,
            ...(p.failed ? { note: `${p.failed} planın konu listesi okunamadı, alınmadı.` } : {}),
          });
        }
      }
      if (pkg.parts.rubrics !== undefined) {
        const r = await importRubricsPackage(institutionId, pkg.parts.rubrics, tx);
        rows.push({ label: "Puan cetvelleri", created: r.created, skipped: r.skipped });
      }
      const report: TransferReport = {
        applied: apply,
        source: { institution: pkg.manifest.institution, exportedAt: pkg.manifest.exportedAt, parts: pkg.manifest.parts },
        rows,
        ...(years ? { years } : {}),
      };
      if (!apply) throw new Preview(report);
      return { report, usedKeys };
    }, { timeout: 120_000, maxWait: 10_000 });
    await removeFiles(institutionId, written.filter((k) => !usedKeys.has(k)));
    return report;
  } catch (e) {
    if (e instanceof Preview) return e.report;
    await removeFiles(institutionId, written);
    throw e;
  }
}
