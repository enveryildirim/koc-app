import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";
import { AppError, invalid } from "@/shared/errors";
import { sniff } from "@/shared/storage";
import { parse, z } from "@/shared/validation";
import { TRANSFER_FORMAT } from "../index";

/**
 * Paket (zip) düzeni:
 *   manifest.json   biçim, şema sürümü, kaynak kurum, tarih, parçalar
 *   catalog.json    her zaman
 *   curriculum.json / questions.json / holidays.json / classes.json / plans.json / rubrics.json   seçildiyse
 *                   (classes: eğitim yılı, sınıflar, sınıf dersleri; plans yalnızca classes ile)
 *   files/<anahtar> soru görselleri, kaynak dosyaları (anahtar = depo anahtarı: <uuid>.<pdf|png|jpg|webp>)
 * Okurken yalnızca bu adlar kabul edilir; dosyaların türü ilk baytlarından doğrulanır, açılmış boyut sınırlıdır.
 */

export const PART_FILES = ["catalog", "curriculum", "questions", "holidays", "classes", "plans", "rubrics"] as const;
export type PartName = (typeof PART_FILES)[number];

const Manifest = z.object({
  app: z.literal("derstakip"),
  format: z.number().int(),
  schema: z.string().max(200),
  exportedAt: z.string().max(40),
  institution: z.string().max(200),
  parts: z.array(z.enum(PART_FILES)).min(1),
}, "Paketin özet dosyası (manifest.json) bozuk.");
export type Manifest = z.output<typeof Manifest>;

const JSON_NAME = new RegExp(`^(manifest|${PART_FILES.join("|")})\\.json$`);
const FILE_NAME = /^files\/([a-z0-9-]{36}\.(pdf|png|jpg|webp))$/;
/** Açılmış hâlde: tek giriş ve toplam üst sınırı (sıkıştırma bombasına karşı). */
const MAX_ENTRY = 80 * 1024 * 1024;
const MAX_TOTAL = 600 * 1024 * 1024;

export function buildPackage(manifest: Manifest, parts: Partial<Record<PartName, unknown>>, files: Map<string, Uint8Array>) {
  const zip: Zippable = { "manifest.json": strToU8(JSON.stringify(manifest, null, 2)) };
  for (const [name, data] of Object.entries(parts)) if (data !== undefined) zip[`${name}.json`] = strToU8(JSON.stringify(data));
  // Görsel ve PDF zaten sıkıştırılmış: yeniden sıkıştırmak yalnızca zaman kaybı
  for (const [key, bytes] of files) zip[`files/${key}`] = [bytes, { level: 0 }];
  return zipSync(zip, { level: 6 });
}

export type ReadPackage = { manifest: Manifest; parts: Partial<Record<PartName, unknown>>; files: Map<string, Uint8Array> };

export function readPackage(bytes: Uint8Array): ReadPackage {
  const bad: string[] = [];
  let total = 0;
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      filter: (f) => {
        if (f.name.endsWith("/")) return false;
        if (!JSON_NAME.test(f.name) && !FILE_NAME.test(f.name)) {
          bad.push(f.name);
          return false;
        }
        total += f.originalSize;
        if (f.originalSize > MAX_ENTRY || total > MAX_TOTAL) throw invalid("Paket açıldığında izin verilen boyutu aşıyor.");
        return true;
      },
    });
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw invalid("Dosya okunamadı; DersTakip'ten indirilen bir paket (.zip) seçin.");
  }
  if (bad.length) throw invalid(`Pakette beklenmeyen dosya var: ${bad.slice(0, 3).join(", ")}.`);
  const manifestBytes = entries["manifest.json"];
  if (!manifestBytes) throw invalid("Bu dosya bir DersTakip paketi değil (manifest.json yok).");
  const manifest = parse(Manifest, readJson(manifestBytes, "manifest.json"));
  if (manifest.format !== TRANSFER_FORMAT) throw invalid("Paket bu sürümün okuyamadığı bir biçimde.");

  const parts: Partial<Record<PartName, unknown>> = {};
  for (const name of manifest.parts) {
    const b = entries[`${name}.json`];
    if (!b) throw invalid(`Pakette ${name}.json eksik.`);
    parts[name] = readJson(b, `${name}.json`);
  }
  const files = new Map<string, Uint8Array>();
  for (const [name, data] of Object.entries(entries)) {
    const m = FILE_NAME.exec(name);
    if (!m) continue;
    if (sniff(data) !== m[2]) throw invalid(`Paketteki ${name} dosyasının türü adıyla uyuşmuyor.`);
    files.set(m[1], data);
  }
  return { manifest, parts, files };
}

function readJson(b: Uint8Array, name: string): unknown {
  try {
    return JSON.parse(strFromU8(b));
  } catch {
    throw invalid(`Paketteki ${name} okunamadı.`);
  }
}
