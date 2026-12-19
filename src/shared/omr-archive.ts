import "server-only";
import { randomUUID } from "crypto";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "fs/promises";
import path from "path";
import { Zip, ZipPassThrough, strToU8 } from "fflate";
import { ymd } from "./date";
import { invalid, tooLarge } from "./errors";
import { STORAGE_ROOT, sniff } from "./storage";

/**
 * Optik arşivi: okutulan form görüntüleri, okuyucunun optimizasyonu için 90 gün saklanır.
 *
 *   STORAGE_DIR/.omr-archive/<gün>/<uuid>.jpg|png|webp   görüntü (tarayıcının gönderdiği hâliyle)
 *   STORAGE_DIR/.omr-archive/<gün>/<uuid>.json           form düzeni (spec), okuyucu sonucu ya da hatası, kayıttaki son cevaplar
 *
 * Klasör adı noktayla başlar: kurum klasörleri (`<ownerId>`) bu adı alamaz, çakışma olmaz.
 * Yetki denetimi route'tadır (yükleme: kurum oturumu, indirme: platform yöneticisi).
 */
export const OMR_ARCHIVE_DAYS = 90;
const ROOT = path.join(STORAGE_ROOT, ".omr-archive");
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^(\d{4}-\d{2}-\d{2})\/([0-9a-f-]{36})$/;
const MAX_IMAGE_MB = 12;
const MAX_META_BYTES = 512 * 1024;

type Meta = {
  id: string;
  at: string;
  ownerId: string;
  image: string;
  /** Formun kaydedileceği API adresi: hangi deneme / kişisel deneme olduğunu gösterir. */
  context?: string;
  fileName?: string;
  width?: number;
  height?: number;
  spec?: unknown;
  scan?: unknown;
  error?: string;
  /** Kullanıcının kontrol edip kaydettiği sonuç: okuyucu çıktısıyla karşılaştırılacak doğru etiket. */
  final?: { studentNo: string; booklet: string; answers: number[][]; savedAt: string };
};

const daysAgo = (days: number) => ymd(Date.now() - days * 86_400_000);

async function days() {
  const names = await readdir(ROOT).catch(() => [] as string[]);
  return names.filter((n) => DAY.test(n)).sort();
}

/** Saklama süresini geçen gün klasörlerini siler. */
export async function pruneOmrArchive() {
  const oldest = daysAgo(OMR_ARCHIVE_DAYS);
  for (const day of await days()) {
    if (day < oldest) await rm(path.join(ROOT, day), { recursive: true, force: true }).catch(() => {});
  }
}

let lastPrune = 0;
function pruneNow() {
  if (Date.now() - lastPrune < 3_600_000) return;
  lastPrune = Date.now();
  void pruneOmrArchive();
}

function short(value: unknown, max: number) {
  return typeof value === "string" ? value.slice(0, max) : undefined;
}

/** form: image (dosya), meta (JSON: context, fileName, width, height, spec, scan | error). */
export async function archiveOmrScan(ownerId: string, form: FormData) {
  const image = form.get("image");
  if (!(image instanceof Blob)) throw invalid("Görüntü yok.");
  if (image.size > MAX_IMAGE_MB * 1024 * 1024) throw tooLarge("Görüntü çok büyük.");
  const bytes = new Uint8Array(await image.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind || kind === "pdf") throw invalid("Görüntü JPEG, PNG ya da WEBP olmalı.");
  const rawMeta = form.get("meta");
  if (typeof rawMeta !== "string" || rawMeta.length > MAX_META_BYTES) throw invalid("Okuma bilgisi geçersiz.");
  const input = JSON.parse(rawMeta) as Record<string, unknown>;

  const day = ymd();
  const uuid = randomUUID();
  const meta: Meta = {
    id: `${day}/${uuid}`,
    at: new Date().toISOString(),
    ownerId,
    image: `${uuid}.${kind}`,
    context: short(input.context, 200),
    fileName: short(input.fileName, 200),
    width: typeof input.width === "number" ? input.width : undefined,
    height: typeof input.height === "number" ? input.height : undefined,
    spec: input.spec,
    scan: input.scan,
    error: short(input.error, 500),
  };
  const dir = path.join(ROOT, day);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, meta.image), bytes);
  await writeFile(path.join(dir, `${uuid}.json`), JSON.stringify(meta));
  pruneNow();
  return { id: meta.id };
}

type Label = { id: string; studentNo: string; booklet: string; answers: number[][] };

function parseLabels(body: unknown): Label[] {
  const items = (body as { items?: unknown })?.items;
  if (!Array.isArray(items) || items.length > 500) throw invalid("Etiket listesi geçersiz.");
  return items.flatMap((item) => {
    const { id, studentNo, booklet, answers } = (item ?? {}) as Record<string, unknown>;
    if (typeof id !== "string" || !ID.test(id) || !Array.isArray(answers)) return [];
    const clean = answers.map((a) => (Array.isArray(a) ? a.filter((n): n is number => Number.isInteger(n)).slice(0, 10) : []));
    return [{ id, studentNo: short(studentNo, 32) ?? "", booklet: short(booklet, 4) ?? "", answers: clean }];
  });
}

/** Kaydedilen formların son cevaplarını arşivdeki okumalara ekler. Başka kurumun kaydı sessizce atlanır. */
export async function labelOmrScans(ownerId: string, body: unknown) {
  let labeled = 0;
  for (const label of parseLabels(body)) {
    const match = ID.exec(label.id);
    if (!match) continue;
    const [, day, uuid] = match;
    const file = path.join(ROOT, day, `${uuid}.json`);
    const meta = await readFile(file, "utf8").then((t) => JSON.parse(t) as Meta).catch(() => null);
    if (!meta || meta.ownerId !== ownerId) continue;
    meta.final = { studentNo: label.studentNo, booklet: label.booklet, answers: label.answers, savedAt: new Date().toISOString() };
    await writeFile(file, JSON.stringify(meta));
    labeled++;
  }
  return { labeled };
}

export type OmrArchiveDay = { day: string; scans: number; labeled: number; failed: number; bytes: number };

/** Gün gün arşiv özeti (yeniden eskiye). */
export async function omrArchiveSummary(): Promise<OmrArchiveDay[]> {
  await pruneOmrArchive();
  const out: OmrArchiveDay[] = [];
  for (const day of (await days()).reverse()) {
    const dir = path.join(ROOT, day);
    const names = await readdir(dir).catch(() => [] as string[]);
    const row: OmrArchiveDay = { day, scans: 0, labeled: 0, failed: 0, bytes: 0 };
    for (const name of names) {
      row.bytes += (await stat(path.join(dir, name)).catch(() => null))?.size ?? 0;
      if (!name.endsWith(".json")) continue;
      row.scans++;
      const meta = await readFile(path.join(dir, name), "utf8").then((t) => JSON.parse(t) as Meta).catch(() => null);
      if (meta?.final) row.labeled++;
      if (meta?.error) row.failed++;
    }
    out.push(row);
  }
  return out;
}

const README = `Optik arşivi
============
Her gün bir klasördür. Her okuma iki dosyadır:
  <uuid>.jpg|png|webp  tarayıcının okuyucuya verdiği görüntü (kamera karesi ya da yüklenen dosya)
  <uuid>.json          okuma bilgisi
JSON alanları:
  spec     formun düzeni (FormSpec); okuyucuyu aynı görüntüyle yeniden çalıştırmak için
  scan     okuyucunun sonucu (ScanResult: işaretler, numara, kitapçık, soru başına okuma)
  error    okunamadıysa hata iletisi
  final    kullanıcının kontrol edip kaydettiği sonuç (studentNo, booklet, answers); doğru etiket budur.
           final yoksa form kaydedilmemiştir (tekrar çekildi, kaldırıldı ya da yarıda bırakıldı).
  context  kaydın gideceği API adresi (deneme kimliği); width/height okuyucunun kullandığı boyut
Görüntüler ${OMR_ARCHIVE_DAYS} gün saklanır. Öğrenci adı ve numarası içerebilir: kurum dışına çıkarmayın.
`;

/** Arşivi zip olarak akıtır (görüntüler sıkıştırılmadan). from: bu günden (dahil) sonrası. */
export async function omrArchiveZip(from?: string) {
  if (from !== undefined && !DAY.test(from)) throw invalid("Tarih YYYY-AA-GG biçiminde olmalı.");
  await pruneOmrArchive();
  const files: { name: string; file: string }[] = [];
  for (const day of await days()) {
    if (from && day < from) continue;
    const names = (await readdir(path.join(ROOT, day)).catch(() => [] as string[])).sort();
    for (const name of names) files.push({ name: `${day}/${name}`, file: path.join(ROOT, day, name) });
  }
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const zip = new Zip((err, chunk, final) => {
    if (err) return controller.error(err);
    controller.enqueue(chunk);
    if (final) controller.close();
  });
  const readme = new ZipPassThrough("BENIOKU.txt");
  let next = 0;
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
      zip.add(readme);
      readme.push(strToU8(README), true);
    },
    async pull() {
      // Her çekişte bir dosya: istemci yavaş indirirse sunucu belleğe yığmaz.
      while (next < files.length) {
        const { name, file } = files[next++];
        const data = await readFile(file).catch(() => null);
        if (!data) continue;
        const entry = new ZipPassThrough(name);
        zip.add(entry);
        entry.push(data, true);
        return;
      }
      if (next === files.length) {
        next++;
        zip.end();
      }
    },
  });
  return { stream, files: files.length, filename: `optik-arsiv-${from ?? daysAgo(OMR_ARCHIVE_DAYS)}_${ymd()}.zip` };
}
