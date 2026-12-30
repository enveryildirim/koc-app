import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { conflict, invalid, notFound } from "@/shared/errors";
import { isStudentNo, MAX_STUDENT_NO, STUDENT_NO_DIGITS } from "@/shared/student-number";
import { field, parse, z } from "@/shared/validation";
import { cleanStudent, normStudentNo, StudentInput } from "../studentInput";
import { createClassroom, normClassName } from "./classrooms";
import { activeAcademicYear } from "./academicYears";
import { changePlacement } from "./placements";

export type StudentFilter = {
  /** Tek sınıf ya da sınıf listesi. `null` = sınıfsız öğrenciler. */
  classroomId?: string | string[] | null;
  /** true: yalnızca bir sınıfa atanmış öğrenciler. */
  hasClassroom?: boolean;
  /** true: yalnızca kurum dışı (STS); false: yalnızca kurum öğrencileri. */
  external?: boolean;
  ids?: string[];
  /** Ad, soyad veya numarada geçen metin. */
  q?: string;
  /**
   * Sınıfın bütün öğrencileri: ana sınıfı burası olanlar + ek üyeler (ClassMember).
   * Ders, yoklama ve değerlendirme listeleri bunu kullanır; `classroomId` yalnızca ana sınıfa bakar.
   */
  inClass?: string;
};
export type StudentOrder = "class" | "name" | "number";

const ORDER: Record<StudentOrder, Prisma.StudentOrderByWithRelationInput[]> = {
  class: [{ classroom: { name: "asc" } }, { studentNo: "asc" }],
  name: [{ firstName: "asc" }, { lastName: "asc" }],
  number: [{ studentNo: "asc" }],
};

/** Kurumun öğrencileri (sınıfıyla birlikte), filtre ve sıralamayla. Sınıf öğrencileri için `{ classroomId }`. */
export async function listStudents(ownerId: string, f: StudentFilter = {}, order: StudentOrder = "class", db: Pick<Prisma.TransactionClient, "student"> = prisma) {
  const where: Prisma.StudentWhereInput = { ownerId };
  if (f.classroomId !== undefined) where.classroomId = Array.isArray(f.classroomId) ? { in: f.classroomId } : f.classroomId;
  else if (f.hasClassroom !== undefined) where.classroomId = f.hasClassroom ? { not: null } : null;
  if (f.external !== undefined) where.external = f.external;
  if (f.ids) where.id = { in: f.ids };
  const and: Prisma.StudentWhereInput[] = [];
  if (f.q) and.push({ OR: [{ firstName: { contains: f.q, mode: "insensitive" } }, { lastName: { contains: f.q, mode: "insensitive" } }, { studentNo: { contains: f.q, mode: "insensitive" } }] });
  if (f.inClass) and.push({ OR: [{ classroomId: f.inClass }, { memberships: { some: { classroomId: f.inClass } } }] });
  if (and.length) where.AND = and;
  return db.student.findMany({ where, include: { classroom: true }, orderBy: ORDER[order] });
}

/** Kurumun öğrencisi (sınıfıyla); yoksa / başka kurumunsa null. */
export async function findStudent(ownerId: string, id: string, db: Pick<Prisma.TransactionClient, "student"> = prisma) {
  return db.student.findFirst({
    where: { id, ownerId },
    include: { classroom: true, memberships: { include: { classroom: { select: { id: true, name: true } } } } },
  });
}

/** Kurumun öğrencisi (sınıfıyla); yoksa / başka kurumunsa notFound. */
export async function getStudent(ownerId: string, id: string) {
  const st = await findStudent(ownerId, id);
  if (!st) throw notFound();
  return st;
}

/**
 * Kurumun öğrencilerini öğrenci numarasıyla eşleyen fonksiyon döndürür (optik / dosya girişleri için).
 * Numaralar normalize edilerek karşılaştırılır ("00123" = "123"). Eşleşme yoksa undefined.
 */
export async function studentNoMatcher(ownerId: string) {
  const students = await prisma.student.findMany({ where: { ownerId }, select: { id: true, studentNo: true } });
  const byNo = new Map(students.map((s) => [normStudentNo(s.studentNo), s.id]));
  return (studentNo: string) => byNo.get(normStudentNo(studentNo));
}

/** En büyük sayısal öğrenci numarası (yoksa 0). */
async function maxStudentNo(ownerId: string) {
  const list = await prisma.student.findMany({ where: { ownerId }, select: { studentNo: true } });
  return list.reduce((m, s) => isStudentNo(s.studentNo) ? Math.max(m, Number(s.studentNo)) : m, 0);
}

/** Sıradaki öğrenci numarası: en büyük geçerli numara + 1. Sınır dolduysa boş döner. */
export async function nextStudentNo(ownerId: string) {
  const n = (await maxStudentNo(ownerId)) + 1;
  return n <= MAX_STUDENT_NO ? String(n) : "";
}

async function assertClassroom(tx: Prisma.TransactionClient, ownerId: string, classroomId: string | null) {
  if (!classroomId) return;
  const active = await activeAcademicYear(ownerId, tx);
  const c = await tx.classroom.findFirst({ where: { id: classroomId, ownerId, academicYearId: active?.id ?? null, archivedAt: null }, select: { id: true } });
  if (!c) throw invalid("Aktif eğitim yılında sınıf bulunamadı.");
}

async function writeStudent(ownerId: string, id: string | null, data: ReturnType<typeof StudentInput.parse>) {
  return prisma.$transaction(async (tx) => {
    await assertClassroom(tx, ownerId, data.classroomId);
    const previous = id ? await tx.student.findFirst({ where: { id, ownerId } }) : null;
    if (id && !previous) throw notFound();
    const clash = await tx.student.findUnique({ where: { ownerId_studentNo: { ownerId, studentNo: data.studentNo } } });
    if (clash && clash.id !== id) throw conflict(id ? "Bu öğrenci numarası başka öğrencide kayıtlı." : "Bu öğrenci numarası zaten kayıtlı.");
    const student = id ? await tx.student.update({ where: { id }, data }) : await tx.student.create({ data: { ownerId, ...data } });
    if (data.classroomId && data.classroomId !== previous?.classroomId) {
      const removed = await tx.classMember.deleteMany({ where: { classroomId: data.classroomId, studentId: student.id } });
      if (removed.count) await changePlacement(tx, student.id, null, data.classroomId, "EXTRA");
    }
    await changePlacement(tx, student.id, data.classroomId, previous?.classroomId ?? null, "MAIN");
    return student;
  });
}

export function createStudent(ownerId: string, input: unknown) {
  return writeStudent(ownerId, null, parse(StudentInput, input));
}

/** Öğrencinin kayıt bilgilerini ve varsa ana sınıf yerleşimini günceller. */
export async function updateStudent(ownerId: string, id: string, input: unknown) {
  await writeStudent(ownerId, id, parse(StudentInput, input));
}

export async function deleteStudent(ownerId: string, id: string) {
  const st = await getStudent(ownerId, id);
  await prisma.student.delete({ where: { id: st.id } });
}

/** Satırların kendisi `cleanStudent` ile tek tek doğrulanır; hatalı satır atlanıp raporlanır. */
const ImportRows = z
  .array(z.record(z.string(), z.unknown(), "Satırlar geçersiz."), "Satır yok.")
  .min(1, "Satır yok.")
  .max(2000, "Tek seferde en fazla 2000 öğrenci yüklenebilir.");

/**
 * Toplu öğrenci yükleme. rows: [{ studentNo, firstName, lastName, className, phone, parentName, parentPhone }]
 * Aynı numara varsa öğrenci güncellenir; sınıf adı yoksa sınıf oluşturulur. Hatalı satırlar atlanıp raporlanır.
 * Numarası boş satırlara sıradaki numaralar verilir (kurumdaki ve dosyadaki en büyük numaradan sonra); `numbered` bunların sayısıdır.
 */
export async function importStudents(ownerId: string, rows: unknown) {
  const list = parse(ImportRows, rows);

  const active = await activeAcademicYear(ownerId);
  const classes = new Map((await prisma.classroom.findMany({ where: { ownerId, academicYearId: active?.id ?? null, archivedAt: null } })).map((c) => [c.name, c.id]));
  let created = 0;
  let updated = 0;
  let numbered = 0;
  const errors: string[] = [];
  const noOf = (r: Record<string, unknown>) => String(r.studentNo ?? "").replace(/\s+/g, "");
  const numbers = list.map(noOf).filter(isStudentNo).map(Number);
  let next = Math.max(await maxStudentNo(ownerId), ...numbers) + 1;

  for (const [i, row] of list.entries()) {
    let r = row;
    if (!noOf(r)) {
      if (next > MAX_STUDENT_NO) {
        errors.push(`Satır ${i + 2}: numara verilemedi (${STUDENT_NO_DIGITS} hane doldu); numarayı elle girin.`);
        continue;
      }
      r = { ...r, studentNo: String(next++) };
      numbered++;
    }
    const className = normClassName(r.className);
    let classroomId: string | null = null;
    if (className) {
      classroomId = classes.get(className) ?? null;
      if (!classroomId) {
        const c = await createClassroom(ownerId, { name: className, level: className.match(/^\d+/)?.[0] ?? "" });
        classes.set(className, c.id);
        classroomId = c.id;
      }
    }
    const { data, error } = cleanStudent({ ...r, classroomId });
    if (!data) {
      errors.push(`Satır ${i + 2}: ${error}`);
      continue;
    }
    const existing = await prisma.student.findUnique({ where: { ownerId_studentNo: { ownerId, studentNo: data.studentNo } } });
    if (existing) {
      await writeStudent(ownerId, existing.id, data);
      updated++;
    } else {
      await writeStudent(ownerId, null, data);
      created++;
    }
  }
  return { created, updated, numbered, errors };
}

/**
 * "Başka birimden ekle": kaynak birimin öğrencileri (kaynağa erişimi sayfa katmanı `identity > requireCopySource` ile
 * denetler). `exists`: aynı numara bu birimde zaten kayıtlı.
 */
export async function studentsForCopy(ownerId: string, sourceOwnerId: string) {
  const [source, numbers] = await Promise.all([
    prisma.student.findMany({
      where: { ownerId: sourceOwnerId, external: false },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      select: { id: true, studentNo: true, firstName: true, lastName: true, classroom: { select: { name: true } } },
    }),
    prisma.student.findMany({ where: { ownerId }, select: { studentNo: true } }),
  ]);
  const taken = new Set(numbers.map((s) => s.studentNo));
  return source.map((s) => ({
    id: s.id, studentNo: s.studentNo, name: `${s.firstName} ${s.lastName}`, className: s.classroom?.name ?? "", exists: taken.has(s.studentNo),
  }));
}

const CopyStudentsInput = z.object({ studentIds: field.ids("Öğrenci seçin.").pipe(z.array(z.string()).max(500, "Tek seferde en fazla 500 öğrenci eklenebilir.")), classroomId: field.optId() });

/**
 * Seçilen öğrencileri kaynak birimden bu birime kopyalar: numara, ad, soyad, telefon ve veli bilgileri. Kayıtlar arasında
 * bağ kurulmaz; sınavlar, yoklama ve notlar kopyalanmaz. Aynı numara bu birimde varsa öğrenci atlanır.
 * Gövde: { studentIds, classroomId? } (sınıf: bu birimin etkin yılındaki sınıf).
 */
export async function copyStudents(ownerId: string, sourceOwnerId: string, input: unknown) {
  const { studentIds, classroomId } = parse(CopyStudentsInput, input);
  const source = await prisma.student.findMany({
    where: { ownerId: sourceOwnerId, id: { in: studentIds }, external: false },
    select: { studentNo: true, firstName: true, lastName: true, phone: true, parentName: true, parentPhone: true },
  });
  const taken = new Set((await prisma.student.findMany({ where: { ownerId }, select: { studentNo: true } })).map((s) => s.studentNo));
  const ids: string[] = [];
  const skipped: string[] = [];
  for (const s of source) {
    if (taken.has(s.studentNo)) {
      skipped.push(`${s.firstName} ${s.lastName} (${s.studentNo})`);
      continue;
    }
    const student = await writeStudent(ownerId, null, parse(StudentInput, { ...s, classroomId, external: false }));
    taken.add(s.studentNo);
    ids.push(student.id);
  }
  return { created: ids.length, ids, skipped };
}
