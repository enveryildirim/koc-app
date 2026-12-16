/**
 * Örnek Kurum birimlerine ek müfredat ve demo soru havuzu (sample-curriculum.ts > UNIT_CURRICULUM, sample-questions.ts).
 * Müfredat birim temizliğiyle (clearUnit) zaten silinir. Demo soruları kaynak notlarından tanınır ve yeniden seed'de
 * yalnız onlar silinir: birimin elle eklenmiş soruları korunur.
 */
import { PrismaClient } from "@prisma/client";
import { createExamFromBank, getExam, importResults } from "@/modules/exams/server";
import { sameSubject } from "@/modules/catalog";
import { isOptical } from "@/modules/question-bank";
import { createWrittenItems } from "@/modules/question-bank/server";
import { keyFor, LETTERS, orderFor } from "../src/modules/exams/domain";
import type { CurriculumRow } from "../src/modules/curriculum";
import type { SampleSet } from "./sample-questions";

export const SAMPLE_SOURCE_NOTE = "Örnek Kurum demo sorusu";

/** Müfredat satırlarını ekler; her ders + düzey setinde sıra, birimde var olan satırların ardından devam eder. */
export async function addCurriculum(prisma: PrismaClient, ownerId: string, rows: CurriculumRow[]) {
  const existing = await prisma.curriculumTopic.groupBy({ by: ["subject", "grade"], where: { ownerId }, _count: { _all: true } });
  const next = new Map(existing.map((e) => [`${e.subject}|${e.grade}`, e._count._all]));
  await prisma.curriculumTopic.createMany({
    data: rows.map((r) => {
      const k = `${r.subject}|${r.grade}`;
      const order = next.get(k) ?? 0;
      next.set(k, order + 1);
      return { ...r, ownerId, order };
    }),
  });
}

/**
 * Demo sorularını soru havuzunun kendi kayıt yoluyla yazar (katalog, kazanım bağı ve arama anahtarı uygulamadaki gibi).
 * ai işaretli setler yapay zekâdan gelmiş gibi kaydedilir ve öğretmen onayı bekler.
 */
export async function seedSampleBank(prisma: PrismaClient, ownerId: string, sets: SampleSet[]) {
  await prisma.questionItem.deleteMany({ where: { ownerId, sourceNote: SAMPLE_SOURCE_NOTE } });
  let count = 0;
  for (const set of sets) {
    const metas = set.questions.map((q) => ({
      ...q, subject: set.subject, grade: set.grade, sourceNote: SAMPLE_SOURCE_NOTE, ...(set.ai ? { basis: "original" } : {}),
    }));
    const { ids } = await createWrittenItems(ownerId, metas, metas.map(() => null), set.ai ? { origin: "AI", aiBy: "Claude" } : { allowSimilar: true });
    count += ids.length;
  }
  return count;
}

/* ------------------------------------ Havuzdan sınav ve denemeler ------------------------------------ */

/** Havuzdan kurulan bir sınav: bölümler ders + düzeyle seçilir; sonuç yoksa (gelecek tarih, çalışma kâğıdı) yalnız kayıt. */
export type BankExamPlan = {
  name: string;
  type: "LGS" | "TYT" | "AYT" | "SERBEST";
  daysAgo: number;
  classes: string[];
  sections: { subject: string; grade: string }[];
  purpose?: "EXAM" | "WORKSHEET";
  booklets?: number;
  /** Dersin bağlanacağı sınıf + ders adı (ders sayfasında ve öğretmen ekranında görünür). */
  course?: { cls: string; name: string };
  /** Yanlış götürmez (imtihanlar): 0. Verilmezse türün varsayılanı. */
  wrongPer?: number;
};

export const BANK_EXAMS: Record<"lise" | "ortaokul" | "dahili" | "acik", BankExamPlan[]> = {
  lise: [
    { name: "9. sınıf ortak tarama sınavı", type: "SERBEST", daysAgo: 12, classes: ["9-A", "9-B"], booklets: 2,
      sections: [{ subject: "Matematik", grade: "9" }, { subject: "Fizik", grade: "9" }, { subject: "Biyoloji", grade: "9" }] },
    { name: "Fizik konu taraması: çembersel hareket – modern fizik", type: "SERBEST", daysAgo: 9, classes: ["12-A"],
      course: { cls: "12-A", name: "Fizik" }, sections: [{ subject: "Fizik", grade: "12" }] },
    { name: "LGS kurum denemesi (soru havuzundan)", type: "LGS", daysAgo: 3, classes: ["8-A", "8-B"], booklets: 2,
      sections: [{ subject: "Türkçe", grade: "8" }, { subject: "Matematik", grade: "8" }, { subject: "Fen Bilimleri", grade: "8" }, { subject: "T.C. İnkılap Tarihi", grade: "8" }] },
    { name: "TYT mini deneme (soru havuzundan)", type: "TYT", daysAgo: -5, classes: [],
      sections: [{ subject: "Türkçe", grade: "TYT" }, { subject: "Matematik", grade: "TYT" }] },
    { name: "Programlama çalışma kâğıdı", type: "SERBEST", purpose: "WORKSHEET", daysAgo: 2, classes: [],
      course: { cls: "10-A", name: "Programlama" }, sections: [{ subject: "Programlama", grade: "10" }] },
  ],
  ortaokul: [
    { name: "7. sınıf Fen ve Matematik taraması", type: "SERBEST", daysAgo: 10, classes: ["7-A"],
      sections: [{ subject: "Matematik", grade: "7" }, { subject: "Fen Bilimleri", grade: "7" }] },
    { name: "LGS kurum denemesi (soru havuzundan)", type: "LGS", daysAgo: 4, classes: ["8-A", "8-B"], booklets: 2,
      sections: [{ subject: "Türkçe", grade: "8" }, { subject: "Matematik", grade: "8" }, { subject: "Fen Bilimleri", grade: "8" }, { subject: "T.C. İnkılap Tarihi", grade: "8" }] },
  ],
  dahili: [
    { name: "Seviye-1 tahriri imtihan: İlmihal, İslam Tarihi, Kur'ân-ı Kerîm", type: "SERBEST", daysAgo: 8, classes: ["SEVİYE-1"], wrongPer: 0,
      sections: [{ subject: "İlmihal", grade: "Seviye-1" }, { subject: "İslam Tarihi", grade: "Seviye-1" }, { subject: "Kur'ân-ı Kerîm", grade: "Seviye-1" }] },
    { name: "Tecvid tahriri imtihanı", type: "SERBEST", daysAgo: 5, classes: ["SEVİYE-2"], wrongPer: 0,
      course: { cls: "SEVİYE-2", name: "Tecvid" }, sections: [{ subject: "Tecvid", grade: "Seviye-2" }] },
  ],
  acik: [
    { name: "Matematik 3 ve Biyoloji 3 tarama sınavı", type: "SERBEST", daysAgo: 11, classes: ["Cumartesi grubu", "Pazar grubu"],
      sections: [{ subject: "Matematik 3", grade: "AÖL" }, { subject: "Biyoloji 3", grade: "AÖL" }] },
  ],
};

/** Öğrencinin kimliğinden sabit başarı (0,35–0,9): aynı öğrenci bütün sınavlarda benzer başarı gösterir. */
function skillOf(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 0.35 + (h % 1000) / 1000 * 0.55;
}

const ymdAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

/**
 * Havuzdaki demo sorularından sınav ve denemeler kurar (uygulamadaki "Soru havuzundan deneme" yolu) ve geçmiş tarihli
 * sınavlara optik okutulmuş gibi sonuç yükler. Zor sorularda doğru oranı düşer; birkaç öğrenci sınava girmemiştir.
 */
export async function seedBankExams(prisma: PrismaClient, ownerId: string, plans: BankExamPlan[]) {
  const items = await prisma.questionItem.findMany({
    where: { ownerId, sourceNote: SAMPLE_SOURCE_NOTE, needsReview: false, archivedAt: null },
    select: { id: true, subject: true, grade: true, type: true, difficulty: true, content: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const byId = new Map(items.map((q) => [q.id, { ...q, options: (JSON.parse(q.content) as { options?: string[] }).options?.length }]));
  const classrooms = await prisma.classroom.findMany({ where: { ownerId }, select: { id: true, name: true } });
  const classId = (name: string) => {
    const c = classrooms.find((x) => x.name === name);
    if (!c) throw new Error(`Sınıf bulunamadı: ${name}`);
    return c.id;
  };
  let made = 0;
  let results = 0;
  for (const plan of plans) {
    const purpose = plan.purpose ?? "EXAM";
    // Ders adı eş adlarıyla eşleşir: Örnek Lise kataloğunda "T.C. İnkılap Tarihi" dersi "İnkılap Tarihi" adını taşır
    const sections = plan.sections.map(({ subject, grade }) => ({
      name: subject,
      items: items.filter((q) => sameSubject(q.subject, subject) && q.grade === grade && (purpose === "WORKSHEET" || isOptical(q.type))).map((q) => q.id),
    }));
    let courseId: string | null = null;
    if (plan.course) {
      const c = await prisma.course.findFirst({ where: { ownerId, classroomId: classId(plan.course.cls), name: plan.course.name }, select: { id: true } });
      courseId = c?.id ?? null;
    }
    const { id } = await createExamFromBank(ownerId, {
      name: plan.name, type: plan.type, purpose, date: ymdAgo(plan.daysAgo), booklets: plan.booklets ?? 1, courseId, sections,
    });
    if (plan.wrongPer !== undefined) await prisma.exam.update({ where: { id }, data: { wrongPer: plan.wrongPer } });
    made++;
    if (purpose === "WORKSHEET" || plan.daysAgo <= 0 || !plan.classes.length) continue;

    // Optik okutulmuş gibi cevaplar: kitapçığa göre anahtar, sorunun zorluğuna ve öğrencinin başarısına göre doğru / yanlış / boş
    const exam = await getExam(ownerId, id);
    const students = await prisma.student.findMany({ where: { ownerId, classroomId: { in: plan.classes.map(classId) } }, select: { id: true, studentNo: true } });
    const choices = LETTERS.slice(0, plan.type === "LGS" ? 4 : 5);
    const rows = students.filter((_, i) => i % 11 !== 7).map((st, i) => {
      const booklet = exam.letters[i % exam.letters.length];
      const skill = skillOf(st.id);
      let answers = "";
      for (const sec of exam.secs) {
        const key = keyFor(sec, booklet);
        const order = orderFor(sec, booklet) ?? key.split("").map((_, j) => j);
        for (let j = 0; j < key.length; j++) {
          const q = byId.get(sec.items?.[order[j]] ?? "");
          const p = Math.max(0.1, Math.min(0.97, skill - ((q?.difficulty ?? 2) - 2) * 0.15));
          const r = Math.random();
          // D/Y soruları optikte A (doğru) / B (yanlış) olarak okunur; çoktan seçmelide şık sayısı sorudan gelir
          const opts = q?.type === "TF" ? "AB" : choices.slice(0, q?.options ?? choices.length);
          answers += r < p ? key[j] : r < p + 0.08 ? " " : pickWrong(opts, key[j]);
        }
      }
      return { studentNo: st.studentNo, booklet, answers };
    });
    const res = await importResults(ownerId, id, { rows, source: "TXT" });
    results += res.saved;
  }
  return { made, results };
}

function pickWrong(choices: string, right: string) {
  const wrong = choices.split("").filter((c) => c !== right);
  return wrong[Math.floor(Math.random() * wrong.length)];
}
