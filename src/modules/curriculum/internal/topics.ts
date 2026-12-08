import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { parse } from "@/shared/validation";
import { invalid } from "@/shared/errors";
import { catalogResolver } from "@/modules/catalog/server";
import { sameSubject } from "@/modules/catalog";
import { gradeScope, gradeSortKey, planSourceOf, SAMPLE_CURRICULUM, topicKey, type CurriculumRow, type OutcomeRow } from "../index";
import { ImportInput, SaveSetInput, SetKeyInput } from "./schemas";

/** Kurumun müfredat setleri (ders + sınıf), konu ve toplam hafta sayılarıyla. */
export async function curriculumSets(ownerId: string, db: Prisma.TransactionClient = prisma) {
  const rows = await db.curriculumTopic.groupBy({
    by: ["subject", "grade"],
    where: { ownerId },
    _count: { _all: true },
    _sum: { weeks: true },
  });
  return rows
    .map((r) => ({ subject: r.subject, grade: r.grade, topics: r._count._all, weeks: r._sum.weeks ?? 0 }))
    .sort((a, b) => gradeSortKey(a.grade).localeCompare(gradeSortKey(b.grade), "tr") || a.subject.localeCompare(b.subject, "tr"));
}

/** Bir setin konuları (sırasıyla). */
export async function curriculumTopics(ownerId: string, subject: string, grade: string) {
  return prisma.curriculumTopic.findMany({ where: { ownerId, subject, grade }, orderBy: { order: "asc" } });
}

/** Kazanım bağlamak için bütün satırlar kimlikleriyle (soru havuzu: question-bank > matchOutcome). */
export async function curriculumOutcomes(ownerId: string, db: Prisma.TransactionClient = prisma): Promise<OutcomeRow[]> {
  return db.curriculumTopic.findMany({
    where: { ownerId },
    orderBy: [{ subject: "asc" }, { grade: "asc" }, { order: "asc" }],
    select: { id: true, subject: true, grade: true, unit: true, topic: true, code: true, outcome: true },
  });
}

/** Tüm müfredat (dışa aktarma ve diğer ekranlardaki konu önerileri için). */
export async function allCurriculum(ownerId: string) {
  return prisma.curriculumTopic.findMany({
    where: { ownerId },
    orderBy: [{ subject: "asc" }, { grade: "asc" }, { order: "asc" }],
    select: { subject: true, grade: true, unit: true, topic: true, code: true, outcome: true, weeks: true, levelId: true },
  });
}

/** Ders → konu adları (tüm düzeyler birleşik, müfredat sırasıyla). Soru havuzu ve anahtar ekranındaki öneriler için. */
export async function curriculumTopicNames(ownerId: string) {
  const rows = await allCurriculum(ownerId);
  const out: Record<string, string[]> = {};
  for (const r of rows) {
    const list = (out[r.subject] ??= []);
    if (!list.includes(r.topic)) list.push(r.topic);
  }
  return out;
}

/**
 * Setlerin satırlarını yazar: her (ders, sınıf) seti verilen sırayla yeniden yazılır. Var olan konuların kimliği
 * korunur (önce benzersiz kazanım kodu, sonra ünite + konu adı), çünkü yıllık plan satırları konuya kimlikle bağlıdır. Yeni konular
 * eklenir, listede olmayanlar silinir (bağlı plan satırları konu metniyle kalır, bağı boşalır).
 */
async function writeSets(ownerId: string, input: CurriculumRow[], tx: Prisma.TransactionClient) {
  // Ders ve düzey kataloğa bağlanır; ad katalogdaki yazılış olur ("T.C. İnkılap Tarihi" → "İnkılap Tarihi", "8. sınıf" → "8")
  const catalog = await catalogResolver(ownerId, tx);
  const rows = input.map((r) => {
    const s = catalog.subject(r.subject);
    if (!s) throw invalid("Ders adı gerekli.");
    const l = catalog.level(r.grade);
    return { ...r, subject: s.name, subjectId: s.id, grade: l?.name ?? r.grade, levelId: l?.id ?? null };
  });
  await catalog.flush();
  const sets = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = `${r.subject}\u0000${r.grade}`;
    let list = sets.get(k);
    if (!list) sets.set(k, (list = []));
    list.push(r);
  }
  for (const list of sets.values()) {
    const { subject, grade, subjectId, levelId } = list[0];
    const existing = await tx.curriculumTopic.findMany({
      where: { ownerId, OR: [{ subject, grade }, ...(levelId ? [{ subjectId, levelId }] : [])] },
      orderBy: [{ order: "asc" }, { id: "asc" }],
      select: { id: true, unit: true, topic: true, code: true },
    });
    const codeKey = (code: string) => code.trim().toUpperCase();
    const oldByCode = new Map<string, typeof existing>();
    for (const row of existing) {
      const code = codeKey(row.code);
      if (!code) continue;
      const matches = oldByCode.get(code) ?? [];
      matches.push(row);
      oldByCode.set(code, matches);
    }
    const counts = new Map<string, number>();
    for (const row of list) {
      const code = codeKey(row.code);
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
    const matched = list.map((row) => {
      const code = codeKey(row.code);
      const matches = oldByCode.get(code);
      return code && counts.get(code) === 1 && matches?.length === 1 ? matches[0].id : undefined;
    });
    const kept = new Set(matched.filter((id): id is string => !!id));
    const newRows = [];
    for (const [order, row] of list.entries()) {
      const code = codeKey(row.code);
      const id = matched[order] ?? existing.find((old) => {
        const oldCode = codeKey(old.code);
        return !kept.has(old.id) && (!code || !oldCode || code === oldCode) &&
          topicKey(old.unit) === topicKey(row.unit) && topicKey(old.topic) === topicKey(row.topic);
      })?.id;
      const data = { ...row, ownerId, order };
      if (id) {
        kept.add(id);
        await tx.curriculumTopic.update({ where: { id }, data });
      } else newRows.push(data);
    }
    const gone = existing.filter((row) => !kept.has(row.id)).map((row) => row.id);
    if (gone.length) await tx.curriculumTopic.deleteMany({ where: { id: { in: gone } } });
    if (newRows.length) await tx.curriculumTopic.createMany({ data: newRows });
  }
  return { sets: sets.size, subjects: [...new Set(rows.map((r) => r.subject))], grades: [...new Set(rows.map((r) => r.grade))] };
}

/** Düzenleme ekranından bir setin tamamını kaydeder (sıra = gönderilen sıra). Boş liste seti siler. */
export async function saveCurriculumSet(ownerId: string, input: unknown, tx: Prisma.TransactionClient) {
  const { subject: s, grade: g, rows: clean } = parse(SaveSetInput, input);
  if (!clean.length) {
    await tx.curriculumTopic.deleteMany({ where: { ownerId, subject: s, grade: g } });
    return { saved: 0, subjects: [s] };
  }
  const w = await writeSets(ownerId, clean, tx);
  // Kaydedilen setin katalogdaki adı ve düzeyi (ekran bu adla yönlenir: "belagat" → "Belâgat")
  return { saved: clean.length, subjects: w.subjects, subject: w.subjects[0], grade: w.grades[0] };
}

/**
 * Excel içe aktarma. mode "replace": dosyada geçen her (ders, sınıf) setinin yerine dosyadaki konular yazılır;
 * "append": var olan setin sonuna eklenir. Dosyada geçmeyen setlere dokunulmaz.
 */
export async function importCurriculum(ownerId: string, input: unknown, tx: Prisma.TransactionClient) {
  const { rows: clean, mode } = parse(ImportInput, input);
  let final = clean;
  if (mode === "append") {
    const keys = [...new Set(clean.map((r) => `${r.subject}\u0000${r.grade}`))];
    const existing = await tx.curriculumTopic.findMany({
      where: { ownerId, OR: keys.map((k) => ({ subject: k.split("\u0000")[0], grade: k.split("\u0000")[1] })) },
      orderBy: { order: "asc" },
      select: { subject: true, grade: true, unit: true, topic: true, code: true, outcome: true, weeks: true },
    });
    final = [...existing, ...clean];
  }
  const { sets, subjects } = await writeSets(ownerId, final, tx);
  return { rows: clean.length, sets, subjects };
}

/** Örnek müfredatı yükler; kurumda zaten bulunan (ders, sınıf) setlerine dokunmaz. */
export async function loadSampleCurriculum(ownerId: string, tx: Prisma.TransactionClient) {
  const have = new Set((await curriculumSets(ownerId, tx)).map((s) => `${s.subject}\u0000${s.grade}`));
  const rows = SAMPLE_CURRICULUM.filter((r) => !have.has(`${r.subject}\u0000${r.grade}`));
  if (!rows.length) return { rows: 0, sets: 0, subjects: [] as string[] };
  return { rows: rows.length, ...(await writeSets(ownerId, rows, tx)) };
}

/** Seti siler. Girdi: { subject, grade } (route sorgu parametrelerinden verir). */
export async function deleteCurriculumSet(ownerId: string, input: unknown, tx: Prisma.TransactionClient) {
  const { subject, grade } = parse(SetKeyInput, input);
  const r = await tx.curriculumTopic.deleteMany({ where: { ownerId, subject, grade } });
  return { deleted: r.count, subjects: [subject] };
}

export type PlanTemplate = { subject: string; grade: string; levelId: string | null; topics: number; source: string };

/**
 * Yıllık plan ekranı için: her sınıfa, düzeyine uyan müfredat setlerinden hazır plan metni.
 * Düzeyi girilmemiş sınıfa bütün setler önerilir.
 */
export async function planTemplatesByClass(ownerId: string, classrooms: { id: string; level: string }[]) {
  const rows = await allCurriculum(ownerId);
  const sets = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = `${r.subject}\u0000${r.grade}`;
    let list = sets.get(k);
    if (!list) sets.set(k, (list = []));
    list.push(r);
  }
  const templates: PlanTemplate[] = [...sets.values()].map((l) => ({
    subject: l[0].subject,
    grade: l[0].grade,
    levelId: l.find((r) => r.levelId)?.levelId ?? null,
    topics: l.length,
    source: planSourceOf(l),
  }));
  return Object.fromEntries(
    classrooms.map((c) => [c.id, c.level ? templates.filter((t) => gradeScope(t.grade).levels.includes(c.level)) : templates]),
  ) as Record<string, PlanTemplate[]>;
}

/**
 * Bir sınıfın bir dersine karşılık gelen müfredat seti (yıllık plan konularını bağlamak için): aynı katalog dersi olan
 * ve düzeyi sınıfın düzeyini kapsayan set; sınıf düzeyiyle birebir aynı olan önceliklidir. Yoksa boş liste.
 */
export async function curriculumForClass(ownerId: string, subject: string, level: string, levelId?: string | null, db: Prisma.TransactionClient = prisma) {
  const select = { id: true, unit: true, topic: true, weeks: true } as const;
  if (levelId) {
    const rows = await db.curriculumTopic.findMany({ where: { ownerId, levelId }, orderBy: { order: "asc" }, select: { ...select, subject: true } });
    return rows.filter((row) => sameSubject(row.subject, subject));
  }
  if (!level) return [];
  const sets = (await curriculumSets(ownerId, db)).filter((s) => sameSubject(s.subject, subject) && gradeScope(s.grade).levels.includes(level));
  const set = sets.find((s) => s.grade === level && s.subject === subject) ?? sets.find((s) => s.grade === level) ?? sets[0];
  if (!set) return [];
  return db.curriculumTopic.findMany({
    where: { ownerId, subject: set.subject, grade: set.grade },
    orderBy: { order: "asc" },
    select,
  });
}
