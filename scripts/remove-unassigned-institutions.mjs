// Türü olmayan (atanmamış: kurumu ve türü boş) birimleri bütün verisiyle kaldırır. Kurum türleri planı, Aşama 2.
// Kuruma bağlı birime, başka birimin hiçbir kaydına ve dosyasına dokunmaz. Hesaplar (User) silinmez; yalnızca
// birimdeki üyelikleri kalkar. Önizlemede "yalnızca bu birime üye hesaplar" ayrıca listelenir.
//
// Adımlar:
//   1) Önizleme (varsayılan): bütün atanmamış birimler kayıt sayılarıyla (öğrenci, deneme, soru, dosya ...) listelenir.
//   2) --apply ile tek birim: önce veritabanı yedeği (<veritabanı klasörü>/backups/kaldirma-<birim>-<zaman>.db, VACUUM INTO),
//      sonra birimin dosya klasörü STORAGE_DIR/<birim> aynı yedek klasörüne taşınır, sonra kayıtlar tek işlemde silinir.
//   3) Doğrulama: diğer birimlerin kayıt sayıları önce ve sonra aynı, kaldırılan birimde kayıt kalmamış olmalı.
//
// Kullanım (container içinde):
//   node scripts/remove-unassigned-institutions.mjs                                              önizleme (hepsi)
//   node scripts/remove-unassigned-institutions.mjs --owner <birim id> --name "<birim adı>"        tek birimin önizlemesi
//   node scripts/remove-unassigned-institutions.mjs --owner <birim id> --name "<birim adı>" --apply   yedekler ve kaldırır
import { PrismaClient } from "@prisma/client";
import { mkdir, readdir, rename, stat } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const ownerArg = arg("--owner");
const nameArg = arg("--name");
const apply = args.includes("--apply");
if (apply && (!ownerArg || !nameArg)) {
  console.error('Kaldırmak için birimi açıkça verin: --owner <birim id> --name "<birim adı>" --apply');
  process.exit(1);
}

const url = process.env.DATABASE_URL ?? "";
if (!url.startsWith("file:")) {
  console.error("DATABASE_URL bir SQLite dosyası olmalı (file:...).");
  process.exit(1);
}
// Prisma göreli yolları şema klasörüne (prisma/) göre çözer
const raw = url.slice("file:".length).split("?")[0];
const dbFile = path.isAbsolute(raw) ? raw : path.resolve("prisma", raw);
const BACKUP_DIR = path.join(path.dirname(dbFile), "backups");
const STORAGE_ROOT = path.resolve(process.env.STORAGE_DIR ?? "storage");
const SAFE_OWNER = /^[A-Za-z0-9_-]{1,64}$/;

const prisma = new PrismaClient();

/**
 * Birim verisi taşıyan her tablo ve bir kaydın o birime ait olduğunu söyleyen filtre. Sıra silme sırasıdır: önce
 * çocuk kayıtlar, sonra yabancı anahtarla bağlanan (Restrict) üst kayıtlar. Şemaya birim verisi tutan tablo eklenince
 * buraya da eklenmeli (test, şemadaki her ownerId / institutionId tablosunun burada olduğunu denetler).
 */
const tables = (ownerId) => {
  const own = { ownerId };
  const viaStudent = { student: own };
  const viaExam = { exam: own };
  return [
    ["examQuestionImage", { exam: viaExam }],
    ["examParticipant", { exam: viaExam }],
    ["examPersonalization", viaExam],
    ["examResult", { OR: [viaExam, viaStudent] }],
    ["exam", own],
    ["periodExamDraft", own],
    ["questionPublication", { OR: [own, { question: own }] }],
    ["questionItem", own],
    ["questionSource", own],
    ["assessmentScore", { OR: [{ assessment: own }, viaStudent] }],
    ["assessment", own],
    ["rubric", own],
    ["homeworkStatus", { OR: [{ homework: own }, viaStudent] }],
    ["homework", own],
    ["attendance", { OR: [{ session: own }, viaStudent] }],
    ["lessonSession", own],
    ["scheduleSlot", own],
    ["course", own],
    ["planItem", { plan: own }],
    ["lessonPlan", own],
    ["calendarEvent", own],
    ["curriculumTopic", own],
    ["parentDispatch", own],
    ["setting", own],
    ["classMember", { OR: [own, viaStudent] }],
    ["studentPlacement", viaStudent],
    ["studentPeriodCourse", { OR: [viaStudent, { academicYear: own }] }],
    ["academicYearExclusion", { OR: [viaStudent, { academicYear: own }] }],
    ["student", own],
    ["classroom", own],
    ["academicYear", own],
    ["accessLink", own],
    ["teacher", own],
    ["subject", own],
    ["level", own],
    ["apiKey", own],
    ["mcpOAuthGrant", own],
    ["invite", { institutionId: ownerId }],
    ["supportMessage", { ticket: { institutionId: ownerId } }],
    ["supportTicket", { institutionId: ownerId }],
    ["sampleInstitution", { institutionId: ownerId }],
    ["institutionMembership", { institutionId: ownerId }],
  ];
};

/** Önizlemede öne çıkan sayılar. */
const LABELS = {
  student: "öğrenci", teacher: "personel", classroom: "sınıf", exam: "deneme", examResult: "deneme sonucu",
  questionItem: "soru", questionSource: "soru kaynağı", lessonSession: "yoklama dersi", homework: "ödev",
  assessment: "değerlendirme", lessonPlan: "yıllık plan", supportTicket: "destek talebi", institutionMembership: "üyelik",
};

async function countsOf(ownerId, db = prisma) {
  const out = {};
  for (const [table, where] of tables(ownerId)) out[table] = await db[table].count({ where });
  return out;
}

async function totals() {
  const out = {};
  for (const [table] of tables("-")) out[table] = await prisma[table].count();
  out.institution = await prisma.institution.count();
  return out;
}

async function folderOf(ownerId) {
  const dir = path.join(STORAGE_ROOT, ownerId);
  if (!SAFE_OWNER.test(ownerId)) return { dir, files: 0, bytes: 0 };
  let files = 0;
  let bytes = 0;
  const walk = async (d) => {
    for (const entry of await readdir(d, { withFileTypes: true }).catch(() => [])) {
      const p = path.join(d, entry.name);
      if (entry.isDirectory()) await walk(p);
      else {
        files++;
        bytes += (await stat(p)).size;
      }
    }
  };
  await walk(dir);
  return { dir, files, bytes };
}

/** Yalnızca bu birime üye olan hesaplar: hesap kalır, birim kalkınca hiçbir birime girişi kalmaz. */
async function soleMembers(ownerId) {
  const members = await prisma.institutionMembership.findMany({
    where: { institutionId: ownerId },
    select: { role: true, user: { select: { id: true, email: true, _count: { select: { memberships: true } } } } },
  });
  return members.filter((m) => m.user._count.memberships === 1).map((m) => `${m.user.email} (${m.role})`);
}

async function preview(institution) {
  const counts = await countsOf(institution.id);
  const folder = await folderOf(institution.id);
  const highlights = Object.fromEntries(Object.entries(LABELS).map(([t, label]) => [label, counts[t]]));
  return {
    birim: { id: institution.id, ad: institution.name, acilis: institution.createdAt.toISOString().slice(0, 10) },
    ozet: { ...highlights, dosya: folder.files, dosyaBoyutuMB: +(folder.bytes / 1024 / 1024).toFixed(1) },
    yalnizcaBuBirimeUyeHesaplar: await soleMembers(institution.id),
    tumTablolar: Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0)),
  };
}

try {
  const unassigned = await prisma.institution.findMany({
    where: { groupId: null, type: null },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, createdAt: true },
  });

  if (!ownerArg) {
    console.log(JSON.stringify({
      kip: "ÖNİZLEME: türü olmayan birimler. Kaldırmak için birimi --owner ve --name ile verip --apply ekleyin.",
      birimSayisi: unassigned.length,
      birimler: await Promise.all(unassigned.map(preview)),
    }, null, 2));
  } else {
    const institution = await prisma.institution.findUnique({ where: { id: ownerArg }, select: { id: true, name: true, createdAt: true, groupId: true, type: true } });
    if (!institution) throw new Error(`Birim bulunamadı: ${ownerArg}`);
    if (institution.name !== nameArg) throw new Error(`Birim adı eşleşmiyor: kayıttaki ad "${institution.name}", verilen "${nameArg}".`);
    if (institution.groupId || institution.type) throw new Error(`"${institution.name}" bir kuruma bağlı ya da türü var; bu betik yalnızca türü olmayan birimi kaldırır.`);
    if (!SAFE_OWNER.test(institution.id)) throw new Error("Birim kimliği beklenen biçimde değil.");

    const report = await preview(institution);
    if (!apply) {
      console.log(JSON.stringify({ kip: "ÖNİZLEME (kaldırmak için --apply ekleyin)", ...report }, null, 2));
    } else {
      // 1) Veritabanı yedeği
      const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "").replace("T", "-");
      await mkdir(BACKUP_DIR, { recursive: true });
      const backupDb = path.join(BACKUP_DIR, `kaldirma-${institution.id}-${stamp}.db`);
      await prisma.$executeRawUnsafe(`VACUUM INTO '${backupDb.replace(/'/g, "''")}'`);

      // 2) Diğer birimlerin sayıları: silmeden önce
      const before = await totals();
      const own = await countsOf(institution.id);

      // 3) Dosya klasörü yedeğe taşınır (silinmez); veritabanı işlemi başarısız olursa geri taşınır
      const folder = await folderOf(institution.id);
      const movedTo = path.join(BACKUP_DIR, `kaldirma-${institution.id}-${stamp}-dosyalar`);
      const hasFolder = await stat(folder.dir).then((s) => s.isDirectory(), () => false);
      if (hasFolder) await rename(folder.dir, movedTo);

      // 4) Kayıtlar tek işlemde
      try {
        await prisma.$transaction(async (tx) => {
          for (const [table, where] of tables(institution.id)) await tx[table].deleteMany({ where });
          await tx.institution.delete({ where: { id: institution.id } });
        }, { timeout: 300_000 });
      } catch (error) {
        if (hasFolder) await rename(movedTo, folder.dir);
        throw error;
      }

      // 5) Doğrulama
      const after = await totals();
      const remaining = await countsOf(institution.id);
      const expected = Object.fromEntries(Object.entries(before).map(([t, n]) => [t, n - (t === "institution" ? 1 : own[t])]));
      const othersOk = Object.entries(expected).every(([t, n]) => after[t] === n);
      const clearedOk = Object.values(remaining).every((n) => n === 0) && !(await prisma.institution.findUnique({ where: { id: institution.id } }));
      console.log(JSON.stringify({
        kip: "KALDIRILDI",
        ...report,
        yedek: { veritabani: backupDb, dosyalar: hasFolder ? movedTo : null },
        dogrulama: othersOk && clearedOk ? "TAMAM" : "HATA",
        ...(othersOk ? {} : { beklenen: expected, sonra: after }),
        ...(clearedOk ? {} : { kalan: remaining }),
      }, null, 2));
      if (!othersOk || !clearedOk) process.exitCode = 1;
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
