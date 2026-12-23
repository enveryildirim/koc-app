// Bir kurumun soru havuzunu ve denemelerini siler. Öğrenciler, sınıflar, eğitim yılları, dönemlik ders
// kayıtları ve ders kataloğu olduğu gibi kalır. Başka kurumun hiçbir kaydına ve dosyasına dokunmaz.
//
// Silinenler: denemeler (sonuçlar, kişisel kitapçık, katılımcı ve cevapları, kitapçık görselleri dahil),
// dönem denemesi taslakları, soru havuzu (sorular, kaynaklar, genel havuz yayınları) ve bunların depo dosyaları.
//
// Kullanım (container içinde, önce yedek alın: npm run db:backup):
//   node scripts/clear-institution-content.mjs --owner <kurum id> --name "<kurum adı>"           önizleme
//   node scripts/clear-institution-content.mjs --owner <kurum id> --name "<kurum adı>" --apply   siler
import { PrismaClient } from "@prisma/client";
import { rm } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const ownerId = arg("--owner");
const name = arg("--name");
const apply = args.includes("--apply");
if (!ownerId || !name) {
  console.error('Kullanım: node scripts/clear-institution-content.mjs --owner <kurum id> --name "<kurum adı>" [--apply]');
  process.exit(1);
}

const STORAGE_ROOT = path.resolve(process.env.STORAGE_DIR ?? "storage");
const prisma = new PrismaClient();

const own = { ownerId };
const viaStudent = { student: own };
const viaExam = { exam: own };

/** Kalması gereken kayıtlar: silmeden önce ve sonra aynı olmalı. */
const keptCounts = async () => ({
  ogrenci: await prisma.student.count({ where: own }),
  egitimYili: await prisma.academicYear.count({ where: own }),
  sinif: await prisma.classroom.count({ where: own }),
  sinifYerlesimi: await prisma.studentPlacement.count({ where: viaStudent }),
  ekSinifUyeligi: await prisma.classMember.count({ where: viaStudent }),
  donemlikDers: await prisma.studentPeriodCourse.count({ where: viaStudent }),
  katalogDersi: await prisma.subject.count({ where: own }),
  katalogDuzeyi: await prisma.level.count({ where: own }),
  sinifDersi: await prisma.course.count({ where: own }),
});

/** Silinecek kayıtlar. */
const deletedCounts = async () => ({
  deneme: await prisma.exam.count({ where: own }),
  denemeSonucu: await prisma.examResult.count({ where: viaExam }),
  kisiselKitapcik: await prisma.examPersonalization.count({ where: viaExam }),
  katilimci: await prisma.examParticipant.count({ where: { exam: viaExam } }),
  kitapcikGorseli: await prisma.examQuestionImage.count({ where: { exam: viaExam } }),
  denemeTaslagi: await prisma.periodExamDraft.count({ where: own }),
  soru: await prisma.questionItem.count({ where: own }),
  genelHavuzYayini: await prisma.questionPublication.count({ where: { question: own } }),
  soruKaynagi: await prisma.questionSource.count({ where: own }),
});

/** Dokunulmayan diğer kayıtlar (bilgi için). */
const untouchedCounts = async () => ({
  personel: await prisma.teacher.count({ where: own }),
  dersProgramiSatiri: await prisma.scheduleSlot.count({ where: own }),
  yoklamaDersi: await prisma.lessonSession.count({ where: own }),
  odev: await prisma.homework.count({ where: own }),
  yillikPlan: await prisma.lessonPlan.count({ where: own }),
  planDisiKonu: await prisma.extraTopic.count({ where: own }),
  degerlendirme: await prisma.assessment.count({ where: own }),
  puanCetveli: await prisma.rubric.count({ where: own }),
  takvimEtkinligi: await prisma.calendarEvent.count({ where: own }),
  mufredatSatiri: await prisma.curriculumTopic.count({ where: own }),
});

const keysOf = (files) => {
  try {
    const v = JSON.parse(files);
    return Array.isArray(v) ? v.filter((k) => typeof k === "string") : [];
  } catch {
    return [];
  }
};

/** Silinecek soruların ve kaynakların depo dosyaları. Yalnızca düz dosya adları kabul edilir. */
async function fileKeys() {
  const [items, sources, publications] = await Promise.all([
    prisma.questionItem.findMany({ where: own, select: { imageKey: true } }),
    prisma.questionSource.findMany({ where: own, select: { files: true } }),
    prisma.questionPublication.findMany({ where: { question: own }, select: { imageKey: true } }),
  ]);
  const keys = [...items.map((r) => r.imageKey), ...publications.map((r) => r.imageKey), ...sources.flatMap((s) => keysOf(s.files))];
  return [...new Set(keys.filter((k) => k && path.basename(k) === k && !k.startsWith(".")))];
}

try {
  const institution = await prisma.institution.findUnique({ where: { id: ownerId }, select: { id: true, name: true } });
  if (!institution) throw new Error(`Kurum bulunamadı: ${ownerId}`);
  if (institution.name !== name) throw new Error(`Kurum adı eşleşmiyor: kayıttaki ad "${institution.name}", verilen "${name}".`);

  const keptBefore = await keptCounts();
  const toDelete = await deletedCounts();
  const keys = await fileKeys();
  const report = {
    kurum: institution,
    kip: apply ? "SİLME" : "ÖNİZLEME (silmek için --apply ekleyin)",
    kalacak: keptBefore,
    silinecek: { ...toDelete, depoDosyasi: keys.length },
    dokunulmayan: await untouchedCounts(),
    depoKlasoru: path.join(STORAGE_ROOT, ownerId),
  };

  if (!apply) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    const examFilter = viaExam;
    await prisma.$transaction(async (tx) => {
      await tx.examQuestionImage.deleteMany({ where: { exam: examFilter } });
      await tx.examParticipant.deleteMany({ where: { exam: examFilter } });
      await tx.examPersonalization.deleteMany({ where: examFilter });
      await tx.examResult.deleteMany({ where: examFilter });
      await tx.exam.deleteMany({ where: own });
      await tx.periodExamDraft.deleteMany({ where: own });
      await tx.questionPublication.deleteMany({ where: { question: own } });
      await tx.questionItem.deleteMany({ where: own });
      await tx.questionSource.deleteMany({ where: own });
    }, { timeout: 120_000 });

    // Dosyalar veritabanı işlemi başarıyla bittikten sonra silinir; yalnızca bu kurumun klasöründen ve listelenen adlarla
    const dir = path.join(STORAGE_ROOT, ownerId);
    let removed = 0;
    for (const key of keys) {
      const file = path.join(dir, key);
      if (path.dirname(file) !== dir) continue;
      await rm(file, { force: true });
      removed++;
    }

    const keptAfter = await keptCounts();
    const remaining = await deletedCounts();
    const keptOk = JSON.stringify(keptAfter) === JSON.stringify(keptBefore);
    const clearedOk = Object.values(remaining).every((n) => n === 0);
    console.log(JSON.stringify({ ...report, silinenDepoDosyasi: removed, sonra: { kalan: keptAfter, silinmesiGerekenKalan: remaining }, dogrulama: keptOk && clearedOk ? "TAMAM" : "HATA" }, null, 2));
    if (!keptOk || !clearedOk) process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
