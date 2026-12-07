import { prisma } from "@/shared/db";
import { conflict, invalid, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { resolveLevel } from "@/modules/catalog/server";

/** Sınıf adları kurum içinde büyük harfe normalize edilerek tutulur. */
export const normClassName = (name: unknown) => String(name ?? "").trim().toLocaleUpperCase("tr-TR");

const className = z
  .string("Sınıf adı gerekli.")
  .transform(normClassName)
  .pipe(z.string().min(1, "Sınıf adı gerekli."));
/** Düzey metni ("9", "9. sınıf", "Seviye-2"); `null` ya da "" = düzey yok. */
const levelText = z.union([z.string(), z.number()], "Geçersiz düzey.").nullable();
const levelOrEmpty = (v: string | number | null | undefined) => (v == null ? "" : String(v));

const ClassroomCreateInput = z.object({
  name: className,
  level: levelText.optional().transform(levelOrEmpty),
});

/** Yalnızca gönderilen alanlar değişir. */
const ClassroomUpdateInput = z.object({
  name: className.optional(),
  level: levelText.optional().transform((v) => (v === undefined ? undefined : levelOrEmpty(v))),
});

const ClassMemberInput = z.object({ studentId: field.id("Öğrenci seçin.") });

/**
 * Kurumun sınıfları (ada göre). `studentCount`: ana sınıfı burası olanlar; `memberCount`: ek üyeler;
 * `mentor`: etüt mesulü (yoksa null). `archived`: yalnızca arşivdekiler (varsayılan: arşivdekiler hariç).
 */
export async function classroomsOf(ownerId: string, opts: { archived?: boolean } = {}) {
  const list = await prisma.classroom.findMany({
    where: { ownerId, archivedAt: opts.archived ? { not: null } : null },
    orderBy: { name: "asc" },
    include: { _count: { select: { students: true, members: true } }, mentor: { select: { id: true, name: true } } },
  });
  return list.map(({ _count, ...c }) => ({ ...c, studentCount: _count.students, memberCount: _count.members }));
}

/** Kurumun sınıfını getirir; yoksa / başka kurumunsa notFound. */
export async function getClassroom(ownerId: string, id: string) {
  const c = await prisma.classroom.findFirst({ where: { id, ownerId } });
  if (!c) throw notFound("Sınıf bulunamadı.");
  return c;
}

/** Yeni sınıf; ad zorunlu ve kurum içinde benzersiz. */
export async function createClassroom(ownerId: string, input: unknown) {
  const { name, level } = parse(ClassroomCreateInput, input);
  if (await prisma.classroom.findUnique({ where: { ownerId_name: { ownerId, name } } })) {
    throw conflict("Bu isimde bir sınıf zaten var.");
  }
  return prisma.classroom.create({ data: { ownerId, name, ...(await levelOf(ownerId, level)) } });
}

/** Sınıf düzeyi: katalogdaki düzeye bağlanır (yoksa açılır; "9. sınıf" → "9"); boş = düzey yok. */
export async function levelOf(ownerId: string, level: string) {
  const l = await resolveLevel(ownerId, level);
  return { level: l?.name ?? "", levelId: l?.id ?? null };
}

/**
 * Sınıfı kaldırır; öğrencisi (ana ya da ek üye) olan sınıf kaldırılamaz.
 * `keepHistory`: sınıfın yoklama, ödev, plan ya da değerlendirme geçmişi var (çağıran route modüllerden sayar). Sınıf silinmez,
 * arşivlenir ve adı "(arşiv)" ekiyle boşaltılır: aynı adla yeni sınıf açılabilir. Geçmişi yoksa dersleriyle birlikte silinir.
 */
export async function deleteClassroom(ownerId: string, id: string, opts: { keepHistory?: boolean } = {}) {
  const c = await prisma.classroom.findFirst({ where: { id, ownerId }, include: { _count: { select: { students: true, members: true } } } });
  if (!c) throw notFound();
  if (c._count.students > 0) throw conflict("Sınıfta öğrenci var. Önce öğrencileri başka sınıfa taşıyın.");
  if (c._count.members > 0) throw conflict("Sınıfta başka sınıftan katılan öğrenci var. Önce onları sınıf sayfasından çıkarın.");
  if (!opts.keepHistory) {
    await prisma.classroom.delete({ where: { id } });
    return { archived: false };
  }
  await prisma.classroom.update({ where: { id }, data: { archivedAt: new Date(), name: await archivedName(ownerId, c.name), mentorId: null } });
  return { archived: true };
}

/** Arşivdeki sınıfın adı: "9-A (ARŞİV)", doluysa "9-A (ARŞİV 2)"… */
async function archivedName(ownerId: string, name: string) {
  const base = `${name} (ARŞİV`;
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? `${base})` : `${base} ${n})`;
    if (!(await prisma.classroom.findUnique({ where: { ownerId_name: { ownerId, name: candidate } }, select: { id: true } }))) return candidate;
  }
}

/** Arşivdeki sınıfı geri alır. Eski adı boşsa geri verilir, doluysa arşiv adıyla kalır (sonra yeniden adlandırılabilir). */
export async function restoreClassroom(ownerId: string, id: string) {
  const c = await getClassroom(ownerId, id);
  if (!c.archivedAt) return;
  const original = c.name.replace(/ \(ARŞİV(?: \d+)?\)$/, "");
  const taken = original !== c.name && (await prisma.classroom.findUnique({ where: { ownerId_name: { ownerId, name: original } }, select: { id: true } }));
  await prisma.classroom.update({ where: { id: c.id }, data: { archivedAt: null, ...(original !== c.name && !taken ? { name: original } : {}) } });
}

/** Sınıf (sayfa için) etüt mesulüyle; yoksa / başka kurumunsa null. */
export async function findClassroom(ownerId: string, id: string) {
  return prisma.classroom.findFirst({ where: { id, ownerId }, include: { mentor: { select: { id: true, name: true } } } });
}

/** Sınıf adı ve düzeyini günceller. */
export async function updateClassroom(ownerId: string, id: string, input: unknown) {
  const c = await getClassroom(ownerId, id);
  const { name, level } = parse(ClassroomUpdateInput, input);
  const data: { name?: string; level?: string; levelId?: string | null } = {};
  if (name !== undefined) {
    const same = await prisma.classroom.findUnique({ where: { ownerId_name: { ownerId, name } } });
    if (same && same.id !== c.id) throw conflict("Bu isimde bir sınıf zaten var.");
    data.name = name;
  }
  if (level !== undefined) Object.assign(data, await levelOf(ownerId, level));
  await prisma.classroom.update({ where: { id: c.id }, data });
}

/**
 * Sınıfın etüt mesulünü atar (`null` = kaldırır). Öğretmenin bu kurumun etüt mesulü olduğunu
 * çağıran doğrular (Teacher tablosu schedule modülünündür; route önce `findTeacher` ile bakar).
 */
export async function setClassroomMentor(ownerId: string, id: string, mentorId: string | null) {
  const c = await getClassroom(ownerId, id);
  await prisma.classroom.update({ where: { id: c.id }, data: { mentorId } });
}

/** Öğrenciyi sınıfa ek üye yapar. Ana sınıfı zaten burasıysa ya da zaten üyeyse hata verir. */
export async function addClassMember(ownerId: string, classroomId: string, input: unknown) {
  const { studentId } = parse(ClassMemberInput, input);
  const c = await getClassroom(ownerId, classroomId);
  const st = await prisma.student.findFirst({ where: { id: studentId, ownerId } });
  if (!st) throw notFound("Öğrenci bulunamadı.");
  if (st.classroomId === c.id) throw conflict("Öğrencinin ana sınıfı zaten bu sınıf.");
  const exists = await prisma.classMember.findUnique({ where: { classroomId_studentId: { classroomId: c.id, studentId } } });
  if (exists) throw conflict("Öğrenci bu sınıfa zaten üye.");
  await prisma.classMember.create({ data: { ownerId, classroomId: c.id, studentId } });
}

/** Öğrencinin bu sınıftaki ek üyeliğini kaldırır (ana sınıfına dokunmaz). */
export async function removeClassMember(ownerId: string, classroomId: string, studentId: string) {
  const m = await prisma.classMember.findFirst({ where: { ownerId, classroomId, studentId } });
  if (!m) throw notFound();
  await prisma.classMember.delete({ where: { id: m.id } });
}

/**
 * Sınıfların öğrencileri (ana sınıf + ek üyeler): sınıf kimliği → (öğrenci kimliği → "Ad Soyad").
 * Ders programı çakışma denetimi kullanır (aynı öğrenci aynı saatte iki derste mi).
 */
export async function classRosters(ownerId: string) {
  const [students, members] = await Promise.all([
    prisma.student.findMany({ where: { ownerId, classroomId: { not: null } }, select: { id: true, firstName: true, lastName: true, classroomId: true } }),
    prisma.classMember.findMany({ where: { ownerId }, select: { classroomId: true, student: { select: { id: true, firstName: true, lastName: true } } } }),
  ]);
  const map = new Map<string, Map<string, string>>();
  const add = (classroomId: string, s: { id: string; firstName: string; lastName: string }) => {
    let roster = map.get(classroomId);
    if (!roster) map.set(classroomId, (roster = new Map()));
    roster.set(s.id, `${s.firstName} ${s.lastName}`);
  };
  // Sorgu sınıfı olanları getirir; kontrol yalnızca tipi daraltır
  for (const s of students) if (s.classroomId) add(s.classroomId, s);
  for (const m of members) add(m.classroomId, m.student);
  return map;
}

/**
 * Etüt mesulünün sorumlu olduğu sınıfları topluca belirler: verilen sınıflar ona atanır (başka mesulden alınır),
 * listede olmayan ve şu an ona ait sınıfların mesulü kaldırılır. Boş liste bütün sınıflarını bırakır
 * (rolü öğretmene dönen kişi için). Kişinin etüt mesulü olduğunu çağıran doğrular (Teacher schedule'ındır).
 */
export async function setMentorClasses(ownerId: string, mentorId: string, classroomIds: string[]) {
  const ids = [...new Set(classroomIds.map(String))];
  const owned = await prisma.classroom.count({ where: { ownerId, id: { in: ids }, archivedAt: null } });
  if (owned !== ids.length) throw invalid("Sınıf bulunamadı.");
  await prisma.$transaction([
    prisma.classroom.updateMany({ where: { ownerId, mentorId, id: { notIn: ids } }, data: { mentorId: null } }),
    prisma.classroom.updateMany({ where: { ownerId, id: { in: ids } }, data: { mentorId } }),
  ]);
}
