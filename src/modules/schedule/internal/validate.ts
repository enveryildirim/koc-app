import { prisma } from "@/shared/db";
import { AppError, invalid } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { getClassroom } from "@/modules/enrollment/server";
import { LESSON_TYPE_KEYS } from "../labels";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export type SlotInput = {
  classroomId: string;
  teacherId: string;
  /** Sınıfın dersi (Course). Program satırı ve ek ders yalnızca var olan bir derse bağlanır; ders Yönetim → Dersler'de açılır. */
  courseId: string;
  /** Dersin adı (courseId'den) */
  subject: string;
  lessonType: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
};

const TIME_MSG = "Başlangıç saati bitişten önce olmalı (SS:DD).";
const time = z.string(TIME_MSG).regex(TIME, TIME_MSG);

const SlotBody = z
  .object({
    classroomId: field.id("Sınıf bulunamadı."),
    teacherId: field.id("Öğretmen bulunamadı."),
    courseId: field.optId(),
    subject: field.optText(200),
    lessonType: z
      .string("Geçersiz ders türü.")
      .nullish()
      .transform((t) => t ?? "GRUP")
      .refine((t) => LESSON_TYPE_KEYS.includes(t), "Geçersiz ders türü."),
    dayOfWeek: field.int(1, 7, "Geçersiz gün."),
    startTime: time,
    endTime: time,
  })
  .refine((b) => !!(b.courseId || b.subject), "Ders seçin.")
  .refine((b) => b.startTime < b.endTime, TIME_MSG);

/**
 * Ders (program kaydı) gövdesini doğrular; sınıf, öğretmen ve dersin aynı kuruma ait olmasını kontrol eder.
 * Ders `courseId` ile (ya da eski istemciler için `subject` adıyla) seçilir ve sınıfta var olmalıdır:
 * programdan ders açılmaz. Geçersizse `invalid` (400) fırlatır.
 */
export async function parseSlot(ownerId: string, input: unknown): Promise<SlotInput> {
  const { classroomId, teacherId, courseId, subject: subjectName, lessonType, dayOfWeek, startTime, endTime } = parse(SlotBody, input);
  const [cls, teacher] = await Promise.all([
    getClassroom(ownerId, classroomId).catch((e) => {
      if (e instanceof AppError && e.kind === "not_found") return null;
      throw e;
    }),
    prisma.teacher.findFirst({ where: { id: teacherId, ownerId, archivedAt: null }, select: { id: true } }),
  ]);
  if (!cls || cls.archivedAt) throw invalid("Sınıf bulunamadı.");
  if (!teacher) throw invalid("Öğretmen bulunamadı.");
  const course = await prisma.course.findFirst({
    where: { ownerId, classroomId, archivedAt: null, ...(courseId ? { id: courseId } : { name: subjectName }) },
    select: { id: true, name: true },
  });
  if (!course) {
    throw invalid(
      courseId
        ? "Ders bu sınıfta bulunamadı."
        : `${cls.name} sınıfında “${subjectName}” dersi yok. Önce Yönetim → Dersler sayfasından ekleyin.`,
    );
  }
  return { classroomId, teacherId, courseId: course.id, subject: course.name, lessonType, dayOfWeek, startTime, endTime };
}
