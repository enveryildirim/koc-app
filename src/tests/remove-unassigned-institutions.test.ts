import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** scripts/remove-unassigned-institutions.mjs: türü olmayan birimin önizlemesi, yedeği ve kaldırılması (kurum türleri, Aşama 2). */

const run = promisify(execFile);
const root = fileURLToPath(new URL("../..", import.meta.url));
const script = join(root, "scripts/remove-unassigned-institutions.mjs");
let dir = "";
let env: NodeJS.ProcessEnv = process.env;
let prisma: PrismaClient;
const ids = { solo: "", shared: "", eski: "", bagli: "", bos: "" };

/** Betiği çalıştırır; çıkış kodu sıfır değilse de çıktıyı döndürür. */
async function script_(...args: string[]) {
  try {
    const { stdout } = await run(process.execPath, [script, ...args], { env, cwd: root });
    return { code: 0, out: stdout, err: "" };
  } catch (e) {
    const error = e as { code: number; stdout: string; stderr: string };
    return { code: error.code, out: error.stdout, err: error.stderr };
  }
}

/** Bir birime her modülden kayıt: öğrenci, sınıf, deneme, ödev, yoklama, değerlendirme, plan, soru, destek talebi ... */
async function fill(ownerId: string, tag: string) {
  const year = await prisma.academicYear.create({ data: { ownerId, year: 2026, startsOn: "2026-09-01", endsOn: "2027-06-30" } });
  const level = await prisma.level.create({ data: { ownerId, code: "9", name: "9", key: "9" } });
  const subject = await prisma.subject.create({ data: { ownerId, code: "MAT", name: "Matematik", key: "matematik" } });
  const classroom = await prisma.classroom.create({ data: { ownerId, name: `${tag} 9-A`, academicYearId: year.id, levelId: level.id } });
  const group = await prisma.classroom.create({ data: { ownerId, name: `${tag} grup` } });
  const student = await prisma.student.create({ data: { ownerId, studentNo: "1", firstName: tag, lastName: "Örnek", classroomId: classroom.id } });
  await prisma.studentPlacement.create({ data: { studentId: student.id, classroomId: classroom.id, kind: "MAIN", startsOn: "2026-09-01" } });
  await prisma.classMember.create({ data: { ownerId, classroomId: group.id, studentId: student.id } });
  const teacher = await prisma.teacher.create({ data: { ownerId, name: `${tag} Hoca`, branch: "Matematik" } });
  await prisma.accessLink.create({ data: { ownerId, teacherId: teacher.id, name: teacher.name, role: "TEACHER", token: `${tag}-token` } });
  const course = await prisma.course.create({ data: { ownerId, classroomId: classroom.id, name: "Matematik", subjectId: subject.id, teacherId: teacher.id } });
  const slot = await prisma.scheduleSlot.create({ data: { ownerId, classroomId: classroom.id, teacherId: teacher.id, courseId: course.id, subject: "Matematik", dayOfWeek: 1, startTime: "09:00", endTime: "09:40" } });
  const session = await prisma.lessonSession.create({ data: { ownerId, slotId: slot.id, classroomId: classroom.id, teacherId: teacher.id, subject: "Matematik", date: "2026-12-14", startTime: "09:00", endTime: "09:40" } });
  await prisma.attendance.create({ data: { sessionId: session.id, studentId: student.id, status: "PRESENT" } });
  const exam = await prisma.exam.create({ data: { ownerId, name: `${tag} deneme`, type: "SERBEST", date: new Date(), sections: "[]" } });
  await prisma.examResult.create({ data: { examId: exam.id, studentId: student.id, answers: "", stats: "[]", totalNet: 0 } });
  const homework = await prisma.homework.create({ data: { ownerId, classroomId: classroom.id, subject: "Matematik", title: "Ödev", dueDate: new Date() } });
  await prisma.homeworkStatus.create({ data: { homeworkId: homework.id, studentId: student.id } });
  await prisma.rubric.create({ data: { ownerId, name: "Cetvel", criteria: "[]" } });
  const assessment = await prisma.assessment.create({ data: { ownerId, courseId: course.id, date: "2026-12-14", title: "Sözlü", type: "ORAL", criteria: "[]", maxTotal: 100 } });
  await prisma.assessmentScore.create({ data: { assessmentId: assessment.id, studentId: student.id } });
  const plan = await prisma.lessonPlan.create({ data: { ownerId, classroomId: classroom.id, subject: "Matematik", year: 2026, startDate: "2026-09-07", source: "Konu" } });
  await prisma.planItem.create({ data: { planId: plan.id, order: 0, topic: "Konu", week: "2026-09-07", endWeek: "2026-09-07" } });
  await prisma.calendarEvent.create({ data: { ownerId, title: "Tatil", startDate: "2026-12-31", endDate: "2026-12-31" } });
  await prisma.curriculumTopic.create({ data: { ownerId, subject: "Matematik", grade: "9", topic: "Kümeler", order: 0, subjectId: subject.id } });
  await prisma.setting.create({ data: { ownerId, key: "k", value: "v" } });
  await prisma.parentDispatch.create({ data: { ownerId, studentId: student.id, weekStart: "2026-12-07" } });
  await prisma.questionSource.create({ data: { ownerId, name: "Kaynak", kind: "PDF", files: "[]" } });
  const question = await prisma.questionItem.create({ data: { ownerId, subject: "Matematik", subjectId: subject.id } });
  await prisma.questionPublication.create({ data: { questionId: question.id, ownerId, subject: "Matematik", type: "MC", content: "?" } });
  const ticket = await prisma.supportTicket.create({ data: { institutionId: ownerId, subject: "Yardım" } });
  await prisma.supportMessage.create({ data: { ticketId: ticket.id, body: "Merhaba" } });
  await prisma.apiKey.create({ data: { ownerId, name: "Anahtar", hash: `${tag}-hash`, prefix: tag } });
  // Dosya deposu
  await mkdir(join(dir, "storage", ownerId), { recursive: true });
  await writeFile(join(dir, "storage", ownerId, "11111111-1111-1111-1111-111111111111.png"), "png");
}

/** Birime ait sayılar: kaldırılmayan birimlerde önce ve sonra aynı olmalı. */
const snapshot = async (ownerId: string) => ({
  student: await prisma.student.count({ where: { ownerId } }),
  attendance: await prisma.attendance.count({ where: { session: { ownerId } } }),
  examResult: await prisma.examResult.count({ where: { exam: { ownerId } } }),
  questionPublication: await prisma.questionPublication.count({ where: { ownerId } }),
  supportMessage: await prisma.supportMessage.count({ where: { ticket: { institutionId: ownerId } } }),
  subject: await prisma.subject.count({ where: { ownerId } }),
  setting: await prisma.setting.count({ where: { ownerId } }),
  membership: await prisma.institutionMembership.count({ where: { institutionId: ownerId } }),
});

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "derstakip-remove-"));
  const db = join(dir, "app.db");
  await writeFile(db, "");
  env = { ...process.env, DATABASE_URL: `file:${db}`, STORAGE_DIR: join(dir, "storage"), CHECKPOINT_DISABLE: "1" };
  const cli = createRequire(import.meta.url).resolve("prisma/build/index.js");
  await run(process.execPath, [cli, "migrate", "deploy", "--schema", join(root, "prisma/schema.prisma")], { env });
  prisma = new PrismaClient({ datasourceUrl: env.DATABASE_URL });

  ids.solo = (await prisma.user.create({ data: { name: "Tek", email: "tek@example.test", passwordHash: "-" } })).id;
  ids.shared = (await prisma.user.create({ data: { name: "Ortak", email: "ortak@example.test", passwordHash: "-" } })).id;
  const group = await prisma.institutionGroup.create({ data: { name: "Örnek Kurum" } });
  ids.eski = (await prisma.institution.create({ data: { name: "Eski Kurum" } })).id;
  ids.bos = (await prisma.institution.create({ data: { name: "Boş Kurum" } })).id;
  ids.bagli = (await prisma.institution.create({ data: { name: "Örnek Lise", type: "HIGH_SCHOOL", groupId: group.id } })).id;
  await prisma.institutionMembership.createMany({
    data: [
      { userId: ids.solo, institutionId: ids.eski, role: "OWNER" },
      { userId: ids.shared, institutionId: ids.eski, role: "OWNER" },
      { userId: ids.shared, institutionId: ids.bagli, role: "OWNER" },
    ],
  });
  await fill(ids.eski, "Eski");
  await fill(ids.bagli, "Lise");
}, 30_000);

afterAll(async () => {
  await prisma?.$disconnect();
  await rm(dir, { recursive: true, force: true });
});

describe("remove-unassigned-institutions", () => {
  it("betikteki tablo listesi şemadaki her birim verisi tablosunu kapsar", async () => {
    const schema = await readFile(join(root, "prisma/schema.prisma"), "utf8");
    const owned = [...schema.matchAll(/model (\w+) \{([\s\S]*?)\n\}/g)]
      .filter(([, , body]) => /^\s+(ownerId|institutionId)\s/m.test(body))
      .map(([, name]) => name[0].toLowerCase() + name.slice(1))
      // Öğretmenin kişisel sorusu kişiye aittir; birim silinince bağı boşalır (SetNull)
      .filter((name) => name !== "personalQuestion");
    const text = await readFile(script, "utf8");
    const listed = new Set([...text.matchAll(/\["(\w+)", /g)].map((m) => m[1]));
    expect(owned.filter((name) => !listed.has(name))).toEqual([]);
  });

  it("önizleme yalnızca türü olmayan birimleri sayılarıyla listeler ve hiçbir şeyi silmez", async () => {
    const before = await snapshot(ids.eski);
    const r = await script_();
    expect(r.code).toBe(0);
    const out = JSON.parse(r.out);
    expect(out.birimler.map((b: { birim: { ad: string } }) => b.birim.ad)).toEqual(["Eski Kurum", "Boş Kurum"]);
    const eski = out.birimler[0];
    expect(eski.ozet).toMatchObject({ öğrenci: 1, deneme: 1, soru: 1, dosya: 1, "destek talebi": 1 });
    expect(eski.yalnizcaBuBirimeUyeHesaplar).toEqual(["tek@example.test (OWNER)"]);
    expect(await snapshot(ids.eski)).toEqual(before);
  });

  it("ad eşleşmezse ya da birim bir kuruma bağlıysa kaldırmaz", async () => {
    const wrong = await script_("--owner", ids.eski, "--name", "Başka", "--apply");
    expect(wrong.code).toBe(1);
    expect(wrong.err).toContain("Birim adı eşleşmiyor");
    const grouped = await script_("--owner", ids.bagli, "--name", "Örnek Lise", "--apply");
    expect(grouped.code).toBe(1);
    expect(grouped.err).toContain("bir kuruma bağlı");
    expect((await script_("--apply")).code).toBe(1);
    expect(await prisma.institution.count()).toBe(3);
  });

  it("yedek alır, dosyaları yedeğe taşır, birimi verisiyle kaldırır; diğer birimlere dokunmaz", async () => {
    const lise = await snapshot(ids.bagli);
    const r = await script_("--owner", ids.eski, "--name", "Eski Kurum", "--apply");
    expect(r.err).toBe("");
    const out = JSON.parse(r.out);
    expect(out.dogrulama).toBe("TAMAM");

    expect(await prisma.institution.findUnique({ where: { id: ids.eski } })).toBeNull();
    expect(await snapshot(ids.eski)).toEqual({ student: 0, attendance: 0, examResult: 0, questionPublication: 0, supportMessage: 0, subject: 0, setting: 0, membership: 0 });
    expect(await snapshot(ids.bagli)).toEqual(lise);
    // Hesaplar kalır
    expect(await prisma.user.count({ where: { id: { in: [ids.solo, ids.shared] } } })).toBe(2);

    // Veritabanı yedeğinde birim duruyor; dosyalar yedek klasörde, diğer birimin dosyası yerinde
    const backup = new PrismaClient({ datasourceUrl: `file:${out.yedek.veritabani}` });
    expect(await backup.student.count({ where: { ownerId: ids.eski } })).toBe(1);
    await backup.$disconnect();
    expect(await readdir(out.yedek.dosyalar)).toEqual(["11111111-1111-1111-1111-111111111111.png"]);
    await expect(stat(join(dir, "storage", ids.eski))).rejects.toThrow();
    expect(await readdir(join(dir, "storage", ids.bagli))).toHaveLength(1);
  }, 30_000);

  it("dosya klasörü olmayan boş birimi de kaldırır", async () => {
    const r = await script_("--owner", ids.bos, "--name", "Boş Kurum", "--apply");
    expect(JSON.parse(r.out)).toMatchObject({ dogrulama: "TAMAM", yedek: { dosyalar: null } });
    expect(await prisma.institution.count()).toBe(1);
  }, 30_000);
});
