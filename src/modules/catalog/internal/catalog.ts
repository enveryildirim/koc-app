import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { conflict, invalid, notFound } from "@/shared/errors";
import { parse, z } from "@/shared/validation";
import { cleanCode, gradeSortKey, levelKey, normGrade, SUBJECT_KINDS, subjectKey, suggestLevelCode, suggestSubjectCode } from "../index";

/** Kurumun ders kataloğu (Türkçe ad sırasıyla). */
export async function listSubjects(ownerId: string, db: Pick<Prisma.TransactionClient, "subject"> = prisma) {
  const rows = await db.subject.findMany({ where: { ownerId }, select: { id: true, code: true, name: true, kind: true } });
  return rows.sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

/** Kurumun düzey listesi (sıra, sonra sınıf sırası). */
export async function listLevels(ownerId: string) {
  const rows = await prisma.level.findMany({ where: { ownerId }, select: { id: true, code: true, name: true, order: true } });
  return rows.sort((a, b) => a.order - b.order || gradeSortKey(a.name).localeCompare(gradeSortKey(b.name), "tr"));
}

/** Düzeyin varsayılan sırası: sayısal sınıflar 1–99, sınav düzeyleri 100+, kuruma özgü düzeyler 200 (aralarında ad sırası). */
const defaultOrder = (name: string) => (/^\d+$/.test(name) ? Number(name) : ["LGS", "TYT", "AYT"].includes(name) ? 100 + ["LGS", "TYT", "AYT"].indexOf(name) : 200);

const squash = (s: string) => String(s ?? "").trim().replace(/\s+/g, " ");
/** Yeni açılan ders / düzey adının ilk harfi büyük ("hadis" → "Hadis", "seviye-9" → "Seviye-9"); gerisi yazıldığı gibi. */
const capFirst = (s: string) => s.charAt(0).toLocaleUpperCase("tr-TR") + s.slice(1);

export type Resolved = { id: string; name: string };

/**
 * Bir istek boyunca ders / düzey adlarını katalog kimliğine çevirir. Katalog bir kez okunur; çağrılar eşzamanlıdır (döngü içinde
 * kullanılabilir). Katalogda olmayan ad için yeni kayıt kimliği hemen verilir ama kayıt `flush()` ile yazılır: bu kimliği kullanan
 * satırlar yazılmadan önce `flush()` çağrılmalıdır. Yazılış farkı aynı ders / düzey sayılır ("ilmihal" → "İlmihal", "9. sınıf" → "9").
 */
export async function catalogResolver(ownerId: string, tx?: Prisma.TransactionClient) {
  const db = tx ?? prisma;
  const [subjects, levels] = await Promise.all([
    db.subject.findMany({ where: { ownerId }, select: { id: true, name: true, key: true, code: true } }),
    db.level.findMany({ where: { ownerId }, select: { id: true, name: true, key: true, code: true } }),
  ]);
  const sByKey = new Map<string, Resolved>(subjects.map((s) => [s.key, { id: s.id, name: s.name }]));
  const lByKey = new Map<string, Resolved>(levels.map((l) => [l.key, { id: l.id, name: l.name }]));
  const sById = new Map(subjects.map((s) => [s.id, s.name]));
  const lById = new Map(levels.map((l) => [l.id, l.name]));
  const sCodes = new Set(subjects.map((s) => s.code));
  const lCodes = new Set(levels.map((l) => l.code));
  const newSubjects: Prisma.SubjectCreateManyInput[] = [];
  const newLevels: Prisma.LevelCreateManyInput[] = [];

  return {
    /** Kimliğin katalogdaki adı (ad değişmiş olabilir: bağlı satırın eski adı yerine bu kullanılır); yoksa undefined. */
    subjectName: (id: string | null | undefined) => (id ? sById.get(id) : undefined),
    levelName: (id: string | null | undefined) => (id ? lById.get(id) : undefined),
    /** Ders adı → katalog dersi; boş adda null. kind yalnızca yeni açılan derste kullanılır. */
    subject(name: string, kind = "SCHOOL"): Resolved | null {
      const clean = capFirst(squash(name));
      const key = subjectKey(clean);
      if (!key) return null;
      const hit = sByKey.get(key);
      if (hit) return hit;
      const row = { id: randomUUID(), ownerId, name: clean, key, kind, code: suggestSubjectCode(clean, sCodes) };
      newSubjects.push(row);
      const r = { id: row.id, name: clean };
      sByKey.set(key, r);
      return r;
    },
    /** Düzey adı → katalog düzeyi; boşta null. */
    level(name: string): Resolved | null {
      const clean = capFirst(normGrade(squash(name)));
      const key = levelKey(clean);
      if (!key) return null;
      const hit = lByKey.get(key);
      if (hit) return hit;
      const row = { id: randomUUID(), ownerId, name: clean, key, order: defaultOrder(clean), code: suggestLevelCode(clean, lCodes) };
      newLevels.push(row);
      const r = { id: row.id, name: clean };
      lByKey.set(key, r);
      return r;
    },
    /** Yeni açılan ders / düzeyleri yazar (yoksa bir şey yapmaz). */
    async flush() {
      if (!newSubjects.length && !newLevels.length) return;
      const s = newSubjects.splice(0);
      const l = newLevels.splice(0);
      try {
        const write = async (client: Prisma.TransactionClient) => {
          if (s.length) await client.subject.createMany({ data: s });
          if (l.length) await client.level.createMany({ data: l });
        };
        if (tx) await write(tx);
        else await prisma.$transaction(write);
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
          throw conflict("Aynı anda aynı ders ya da düzey eklendi; işlemi tekrar deneyin.");
        throw e;
      }
    },
  };
}

/** Tek ders adını katalog dersine çevirir; yoksa açar. */
export async function resolveSubject(ownerId: string, name: string, kind = "SCHOOL", tx?: Prisma.TransactionClient) {
  const r = await catalogResolver(ownerId, tx);
  const s = r.subject(name, kind);
  if (!s) throw invalid("Ders adı gerekli.");
  await r.flush();
  return s;
}

/** Tek düzey adını katalog düzeyine çevirir; yoksa açar. Boş düzeyde null. */
export async function resolveLevel(ownerId: string, name: string) {
  const r = await catalogResolver(ownerId);
  const l = r.level(name);
  await r.flush();
  return l;
}

/* ------------------------------ Katalog yönetimi (Dersler → Katalog) ------------------------------ */

/**
 * Katalog ve her kaydın kullanımı (kaç sınıf dersinde, soruda, müfredat satırında…). Sayımlar katalog tablosunun ilişkilerinden
 * okunur; yazma yoktur.
 */
export async function catalogOverview(ownerId: string) {
  const [subjects, levels] = await Promise.all([
    prisma.subject.findMany({
      where: { ownerId },
      select: { id: true, code: true, name: true, kind: true, _count: { select: { courses: true, questions: true, topics: true, homeworks: true, plans: true, periodCourses: true, officialResults: true, schoolGrades: true } } },
    }),
    prisma.level.findMany({
      where: { ownerId },
      select: { id: true, code: true, name: true, order: true, _count: { select: { classrooms: true, questions: true, topics: true, curriculumPlans: true } } },
    }),
  ]);
  subjects.sort((a, b) => a.name.localeCompare(b.name, "tr"));
  levels.sort((a, b) => a.order - b.order || gradeSortKey(a.name).localeCompare(gradeSortKey(b.name), "tr"));
  return {
    subjects: subjects.map(({ _count, ...s }) => ({ ...s, uses: _count })),
    levels: levels.map(({ _count, ...l }) => ({ ...l, uses: _count })),
  };
}

const NAME_MAX = 60;

/** Ad: boşluklar sadeleşir, ilk harf büyür. */
const nameField = (what: string) =>
  z
    .string(`${what} adı gerekli.`)
    .transform((v) => capFirst(squash(v)))
    .refine((n) => !!n, `${what} adı gerekli.`)
    .refine((n) => n.length <= NAME_MAX, `${what} adı en fazla ${NAME_MAX} karakter olabilir.`);
const levelName = nameField("Düzey").transform((n) => capFirst(normGrade(n)));

const CODE_MSG = "Kod gerekli: harf ve rakam (ör. ILM, S2).";
const codeField = z
  .string(CODE_MSG)
  .transform(cleanCode)
  .refine((c) => !!c, CODE_MSG);
/** Eklerken kod boş bırakılabilir (addan önerilir). */
const optCode = z.preprocess((v) => v || undefined, codeField.optional());

const KIND_MSG = "Geçersiz ders türü.";
const kindField = z.string(KIND_MSG).refine((k) => SUBJECT_KINDS.includes(k), KIND_MSG);

const SubjectCreateInput = z.object({
  name: nameField("Ders"),
  code: optCode,
  kind: z.preprocess((v) => v || undefined, kindField.default("SCHOOL")),
});

/** Kaynak dersin adını ve kodunu katalog biçimine çevirir. */
export function codedSubjectDraft(input: { code: string; name: string }) {
  const draft = SubjectCreateInput.safeParse(input);
  if (!draft.success || !draft.data.code) return null;
  const { name, code } = draft.data;
  const key = subjectKey(name);
  return key ? { name, code, key } : null;
}
/** Güncelleme: gönderilmeyen alan değişmez. */
const SubjectUpdateInput = z.object({ name: nameField("Ders").optional(), code: codeField.optional(), kind: kindField.optional() });
const LevelCreateInput = z.object({ name: levelName, code: optCode });
const LevelUpdateInput = z.object({ name: levelName.optional(), code: codeField.optional() });

/** Benzersizlik ihlalini anlaşılır çakışma hatasına çevirir. */
function uniqueError(e: unknown, what: string): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    const target = String((e.meta as { target?: unknown } | undefined)?.target ?? "");
    throw conflict(target.includes("code") ? "Bu kod başka bir kayıtta kullanılıyor." : `Bu adla ${what} zaten var.`);
  }
  throw e;
}

/** Aynı anahtarlı başka kayıt varsa adını söyleyen çakışma hatası. */
async function checkSubjectKey(ownerId: string, key: string, exceptId?: string, db: Prisma.TransactionClient = prisma) {
  const other = await db.subject.findFirst({ where: { ownerId, key, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { name: true } });
  if (other) throw conflict(`Katalogda "${other.name}" dersi var; bu ad onunla aynı sayılır.`);
}
async function checkLevelKey(ownerId: string, key: string, exceptId?: string, db: Prisma.TransactionClient = prisma) {
  const other = await db.level.findFirst({ where: { ownerId, key, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { name: true } });
  if (other) throw conflict(`Listede "${other.name}" düzeyi var; bu ad onunla aynı sayılır.`);
}

/** Kataloğa ders ekler. Gövde: { name, code?, kind? } (kod boşsa addan önerilir). */
export async function createSubject(ownerId: string, input: unknown, db: Prisma.TransactionClient = prisma) {
  const b = parse(SubjectCreateInput, input);
  const { name, kind } = b;
  const key = subjectKey(name);
  await checkSubjectKey(ownerId, key, undefined, db);
  const code = b.code ?? suggestSubjectCode(name, new Set((await db.subject.findMany({
    where: { ownerId }, select: { code: true },
  })).map((s) => s.code)));
  return db.subject.create({ data: { ownerId, name, key, kind, code } }).catch((e) => uniqueError(e, "ders"));
}

/**
 * Katalog dersini günceller. Gövde: { name?, code?, kind? }. Ad değişirse dönen `renamed` doludur: çağıran, bu derse bağlı kayıtların
 * ad sütunlarını yeni adla eşitletir (her modül kendi tablosunu; bkz. api/kurum/katalog). Tür yalnızca yeni sınıf derslerinin varsayılanıdır.
 */
export async function updateSubject(ownerId: string, id: string, input: unknown, db: Prisma.TransactionClient = prisma) {
  const b = parse(SubjectUpdateInput, input);
  const s = await db.subject.findFirst({ where: { id, ownerId } });
  if (!s) throw notFound("Ders bulunamadı.");
  const data: Prisma.SubjectUpdateInput = {};
  if (b.name !== undefined) {
    const name = b.name;
    if (name !== s.name) {
      const key = subjectKey(name);
      if (key !== s.key) await checkSubjectKey(ownerId, key, s.id, db);
      Object.assign(data, { name, key });
    }
  }
  if (b.code !== undefined) data.code = b.code;
  if (b.kind !== undefined) data.kind = b.kind;
  const row = await db.subject.update({ where: { id: s.id }, data }).catch((e) => uniqueError(e, "ders"));
  return { ...row, renamed: b.name !== undefined ? { id: row.id, name: row.name } : null };
}

/** Kullanılmayan katalog dersini siler (sınıf dersi, soru, müfredat, ödev ya da plan bağlıysa silinmez). */
export async function deleteSubject(ownerId: string, id: string) {
  const s = await prisma.subject.findFirst({ where: { id, ownerId }, select: { id: true, _count: { select: { courses: true, questions: true, topics: true, homeworks: true, plans: true, periodCourses: true, officialResults: true, schoolGrades: true } } } });
  if (!s) throw notFound("Ders bulunamadı.");
  if (Object.values(s._count).some(Boolean)) throw conflict("Bu ders kullanılıyor; önce bağlı kayıtları başka derse taşıyın ya da silin.");
  await prisma.subject.delete({ where: { id: s.id } });
}

/** Listeye düzey ekler. Gövde: { name, code? }. */
export async function createLevel(ownerId: string, input: unknown) {
  const b = parse(LevelCreateInput, input);
  const name = b.name;
  const key = levelKey(name);
  await checkLevelKey(ownerId, key);
  const taken = new Set((await prisma.level.findMany({ where: { ownerId }, select: { code: true } })).map((l) => l.code));
  const code = b.code ?? suggestLevelCode(name, taken);
  return prisma.level.create({ data: { ownerId, name, key, code, order: defaultOrder(name) } }).catch((e) => uniqueError(e, "düzey"));
}

/** Düzeyi günceller. Gövde: { name?, code? }. Ad değişirse `renamed` doludur (bkz. updateSubject). */
export async function updateLevel(ownerId: string, id: string, input: unknown, db: Prisma.TransactionClient = prisma) {
  const b = parse(LevelUpdateInput, input);
  const l = await db.level.findFirst({ where: { id, ownerId } });
  if (!l) throw notFound("Düzey bulunamadı.");
  const data: Prisma.LevelUpdateInput = {};
  if (b.name !== undefined) {
    const name = b.name;
    if (name !== l.name) {
      const key = levelKey(name);
      if (key !== l.key) await checkLevelKey(ownerId, key, l.id, db);
      Object.assign(data, { name, key }); // sıra korunur: düzey listede yerinden oynamaz
    }
  }
  if (b.code !== undefined) data.code = b.code;
  const row = await db.level.update({ where: { id: l.id }, data }).catch((e) => uniqueError(e, "düzey"));
  return { ...row, renamed: b.name !== undefined ? { id: row.id, name: row.name } : null };
}

/** Kullanılmayan düzeyi siler. */
export async function deleteLevel(ownerId: string, id: string) {
  const l = await prisma.level.findFirst({ where: { id, ownerId }, select: { id: true, _count: { select: { classrooms: true, questions: true, topics: true, curriculumPlans: true } } } });
  if (!l) throw notFound("Düzey bulunamadı.");
  if (Object.values(l._count).some(Boolean)) throw conflict("Bu düzey sınıf, soru, müfredat veya yıllık planda kullanılıyor.");
  await prisma.level.delete({ where: { id: l.id } });
}

/**
 * Ekranların ders ve düzey seçenekleri: katalogdaki adlar. Etüt türündeki dersler soru / müfredat seçeneği değildir.
 */
export async function catalogNames(ownerId: string) {
  const [subjects, levels] = await Promise.all([listSubjects(ownerId), listLevels(ownerId)]);
  return { subjects: subjects.filter((s) => s.kind !== "STUDY").map((s) => s.name), grades: levels.map((l) => l.name) };
}
