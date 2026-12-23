import type { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db";
import { notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { topicKey } from "@/modules/curriculum";
import { academicYearForDate, getClassroom } from "@/modules/enrollment/server";
import { attendanceSheet, listCourses, teachesSubject } from "@/modules/schedule/server";
import { schoolYearOf } from "../calendar";
import { byWeek } from "../plan";

/**
 * Plan dışı işlenen konular: derste yıllık planda olmayan bir konu işlendiyse. Plan satırı olarak tutulmaz; çünkü plan
 * düzenlenince metinde olmayan satırlar silinir ve ek satır ilerleme / gecikme hesabını bozar.
 */

const ExtraTopicInput = z.object({
  classroomId: field.id("Sınıf bulunamadı."),
  subject: field.text(200, "Ders adı gerekli."),
  topic: field.text(200, "Konuyu yazın."),
  date: field.ymd(),
  sessionId: field.optId(),
});

type Lesson = { classroomId: string; subject: string; date: string; sessionId: string | null };

/** Oturum gerçekten bu dersin mi (sınıf, ders, gün)? Değilse null. */
async function sessionOf(ownerId: string, l: Lesson) {
  const lesson = l.sessionId ? (await attendanceSheet(ownerId, { sessionId: l.sessionId }))?.lesson : null;
  return lesson && lesson.classroomId === l.classroomId && lesson.subject === l.subject && lesson.date === l.date ? lesson : null;
}

/** Öğretmen yalnızca girdiği sınıf + dersin ya da kendi oturumunun (ek ders) konusunu yazar. */
async function assertTeaches(ownerId: string, teacherId: string | undefined, l: Lesson, session: { teacherId: string } | null) {
  if (!teacherId || session?.teacherId === teacherId) return;
  if (!(await teachesSubject(ownerId, teacherId, l.classroomId, l.subject))) throw notFound("Ders bulunamadı.");
}

/**
 * Derste işlenen konuyu adıyla kaydeder. Ad plandaki işlenmemiş bir konuyla aynıysa o konu "işlendi" olur (`planned: true`);
 * değilse plan dışı konu eklenir. Aynı gün aynı ad ikinci kez eklenmez.
 */
export async function addLessonTopic(ownerId: string, input: unknown, opts: { teacherId?: string } = {}) {
  const b = parse(ExtraTopicInput, input);
  const classroom = await getClassroom(ownerId, b.classroomId);
  const session = await sessionOf(ownerId, b);
  await assertTeaches(ownerId, opts.teacherId, b, session);
  const sessionId = session ? b.sessionId : null;
  const key = topicKey(b.topic);
  const year = (await academicYearForDate(ownerId, b.date))?.year ?? schoolYearOf(b.date);
  const courses = await listCourses(ownerId, { classroomId: classroom.id });
  return prisma.$transaction(async (tx) => {
    const plan = await tx.lessonPlan.findFirst({
      where: { ownerId, classroomId: classroom.id, subject: b.subject, year },
      select: { subjectId: true, items: { where: { doneDate: null } } },
    });
    const item = byWeek(plan?.items ?? []).find((i) => topicKey(i.topic) === key);
    if (item) {
      await tx.planItem.update({ where: { id: item.id }, data: { doneDate: b.date, sessionId } });
      return { id: item.id, planned: true };
    }
    const sameDay = await tx.extraTopic.findMany({ where: { ownerId, classroomId: classroom.id, subject: b.subject, date: b.date } });
    const existing = sameDay.find((x) => topicKey(x.topic) === key);
    if (existing) return { id: existing.id, planned: false };
    const courseId = courses.find((c) => c.name === b.subject)?.id;
    const subjectId = plan?.subjectId ?? (courseId ? (await tx.course.findUnique({ where: { id: courseId }, select: { subjectId: true } }))?.subjectId : null) ?? null;
    const row = await tx.extraTopic.create({
      data: { ownerId, classroomId: classroom.id, subject: b.subject, subjectId, topic: b.topic, date: b.date, sessionId },
    });
    return { id: row.id, planned: false };
  });
}

/** Plan dışı konuyu siler (yanlış yazıldıysa). */
export async function deleteExtraTopic(ownerId: string, id: string, opts: { teacherId?: string } = {}) {
  const row = await prisma.extraTopic.findFirst({ where: { id, ownerId } });
  if (!row) throw notFound("Konu bulunamadı.");
  await assertTeaches(ownerId, opts.teacherId, row, await sessionOf(ownerId, row));
  await prisma.extraTopic.delete({ where: { id: row.id } });
}

/** Sınıfın [from, to] arasında işlenen plan dışı konuları (tarih sırasıyla); `subject` verilirse yalnız o ders. */
export function extraTopicsBetween(ownerId: string, classroomId: string, from: string, to: string, subject?: string) {
  return prisma.extraTopic.findMany({
    where: { ownerId, classroomId, date: { gte: from, lte: to }, ...(subject === undefined ? {} : { subject }) },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    select: { id: true, subject: true, topic: true, date: true, sessionId: true },
  });
}

/** Katalogdaki ders adı değişince plan dışı konulardaki ad da güncellenir. */
export async function syncExtraTopicNames(ownerId: string, subject: { id: string; name: string }, tx: Prisma.TransactionClient) {
  await tx.extraTopic.updateMany({ where: { ownerId, subjectId: subject.id, subject: { not: subject.name } }, data: { subject: subject.name } });
}

/** Sınıf dersi başka katalog dersine çevrilince plan dışı konular da taşınır. */
export async function moveClassExtraTopics(
  ownerId: string, classroomId: string, from: { id: string | null; name: string }, to: { id: string; name: string }, tx: Prisma.TransactionClient,
) {
  await tx.extraTopic.updateMany({
    where: { ownerId, classroomId, OR: [...(from.id ? [{ subjectId: from.id }] : []), { subjectId: null, subject: from.name }] },
    data: { subjectId: to.id, subject: to.name },
  });
}
