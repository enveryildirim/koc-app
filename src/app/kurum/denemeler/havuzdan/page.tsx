import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireOwner } from "@/modules/identity/server";
import { bankPickerItems, similarPairs } from "@/modules/question-bank/server";
import { listCourses } from "@/modules/schedule/server";
import { curriculumOutcomes } from "@/modules/curriculum/server";
import { gradeSortKey, subjectKey, topicKey } from "@/modules/curriculum";
import { activeAcademicYear, classroomsOf, findStudent } from "@/modules/enrollment/server";
import { buildSubjectSections } from "@/modules/exams";
import { bankUsage, findExam } from "@/modules/exams/server";
import { ymd } from "@/shared/date";
import BankExamBuilder from "@/modules/exams/ui/BankExamBuilder";
import { Empty, PageHeader } from "@/shared/ui/kurum";
import { schoolYearOf } from "@/modules/planning";
import { examTopicPlans } from "@/modules/planning/server";
import { studentExamCourses } from "@/modules/exams/ui/studentExamTopics";
import { experienceFor } from "../../_turler/sunucu";

export const dynamic = "force-dynamic";

/**
 * `?course=` ile ders seçili açılır (sınıf sayfasından "çalışma kağıdı / sınav hazırla").
 * `?select=id1,id2&purpose=worksheet|exam&group=subject&name=…`: sorular seçili açılır (yanlışlardan tekrar sayfasından).
 * `?edit=<deneme>`: havuzdan kurulmuş, sonucu girilmemiş denemenin soruları düzenlenir.
 * `?student=<öğrenci>`: öğrencinin derslerinden özel deneme hazırlanır.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ course?: string; select?: string; purpose?: string; group?: string; name?: string; edit?: string; student?: string }> }) {
  const ownerId = await requireOwner();
  const { newExam } = await experienceFor(ownerId);
  const sp = await searchParams;
  const exam = sp.edit ? await findExam(ownerId, sp.edit) : null;
  if (sp.edit && !exam) notFound();
  const studentId = exam ? exam.targetStudentId : sp.student;
  const student = studentId ? await findStudent(ownerId, studentId) : null;
  if (studentId && !student) notFound();
  const roomIds = student ? [...new Set([...(student.classroomId ? [student.classroomId] : []), ...student.memberships.map((m) => m.classroomId)])] : [];
  const inExam = exam ? exam.secs.flatMap((s) => s.items ?? []) : [];
  if (exam && (!inExam.length || exam.resultCount)) redirect(`/kurum/denemeler/${exam.id}`);
  const [bank, usage, courses, similar, rooms, plans, outcomes] = await Promise.all([
    bankPickerItems(ownerId, 5000, inExam),
    bankUsage(ownerId, exam?.id),
    listCourses(ownerId),
    similarPairs(ownerId),
    classroomsOf(ownerId),
    student ? activeAcademicYear(ownerId).then((year) => examTopicPlans(ownerId, roomIds, year?.year ?? schoolYearOf(ymd()))) : [],
    curriculumOutcomes(ownerId),
  ]);
  const levelOf = new Map(rooms.map((r) => [r.id, r.level ?? ""]));
  const studentSetup = student ? {
    id: student.id,
    name: `${student.firstName} ${student.lastName}`,
    courses: studentExamCourses(courses.filter((course) => course.kind !== "STUDY" && roomIds.includes(course.classroomId))
      .map((course) => ({ ...course, level: levelOf.get(course.classroomId) || student.classroom?.level || "" })), plans, outcomes),
  } : undefined;
  // Havuzdaki sınıf / seviye değerleri, sınıf sırasıyla (sınıf süzgeci)
  const grades = [...new Set(bank.map((q) => q.grade).filter(Boolean))].sort((a, b) => gradeSortKey(a).localeCompare(gradeSortKey(b), "tr"));
  // Konu süzgeci müfredat sırasıyla dizilsin: "ders<TAB>konu" → müfredattaki sırası (müfredatta olmayan konu yok)
  const outcomesById = new Map(outcomes.map((row) => [row.id, row]));
  const curOrder = new Map<string, number>();
  for (const [i, row] of outcomes.entries()) {
    const key = `${subjectKey(row.subject)}\t${topicKey(row.topic)}`;
    if (!curOrder.has(key)) curOrder.set(key, i);
  }
  const topicRank: Record<string, number> = {};
  const edit = exam
    ? {
        id: exam.id,
        name: exam.name,
        type: exam.type,
        date: ymd(exam.date),
        booklets: exam.letters.length,
        purpose: exam.purpose,
        courseId: exam.courseId ?? "",
        sections: exam.secs.flatMap((s) => (s.items?.length ? [{ name: s.name, items: s.items }] : [])),
      }
    : undefined;
  const bankById = new Map(bank.map((q) => [q.id, q]));
  const picked = [...new Set((sp.select ?? "").split(",").filter((x) => bankById.has(x)))];
  const presetSections = picked.length && sp.group === "subject" ? buildSubjectSections(picked, (id) => bankById.get(id)?.subject ?? "") : undefined;
  const preset = picked.length ? { items: picked, sections: presetSections, name: (sp.name ?? "").slice(0, 120), worksheet: sp.purpose === "worksheet" } : undefined;
  const studentSubjects = new Set(studentSetup?.courses.map((course) => subjectKey(course.subject)));
  const existingIds = new Set(inExam);
  const items = bank.filter((q) => !studentSetup || studentSubjects.has(subjectKey(q.subject)) || existingIds.has(q.id))
    .map((q) => {
      const outcome = outcomesById.get(q.curriculumTopicId ?? "");
      const name = outcome?.topic ?? q.topic;
      const rank = curOrder.get(`${subjectKey(q.subject)}\t${topicKey(name)}`);
      if (rank !== undefined) topicRank[`${q.subject}\t${name}`] = rank;
      return {
        ...q,
        curriculumTopicId: outcome?.id ?? null,
        curriculumTopicName: outcome?.topic,
        uses: usage.usage[q.id]?.uses.length ?? 0,
        classIds: usage.usage[q.id]?.classIds ?? [],
      };
    });
  return (
    <div>
      {exam ? (
        <PageHeader title="Soruları düzenle" sub="Soru ekleyin, çıkarın ya da sırasını değiştirin; kaydedince cevap anahtarı, konular ve kitapçıklar yeniden hazırlanır. Sorunun kendisi soru havuzunda düzenlenir." back={{ href: `/kurum/denemeler/${exam.id}`, label: exam.name }} />
      ) : studentSetup ? (
        <PageHeader title="Özel deneme hazırla" sub={`${studentSetup.name} için ders ve konu dağılımını seçin.`} back={{ href: `/kurum/ogrenciler/${studentSetup.id}#sinavlar`, label: studentSetup.name }} />
      ) : (
        <PageHeader title="Havuzdan sınav / çalışma kağıdı" sub="Bölümlere havuzdan soru seçin; cevap anahtarı ve konular kendiliğinden dolar. Çalışma kağıdı puanlanmaz, yalnızca yazdırılır." back={{ href: "/kurum/denemeler", label: "Denemeler" }} />
      )}
      {studentSetup && !studentSetup.courses.length && !edit ? (
        <Empty>Öğrencinin aktif sınıf veya gruplarında ders kaydı yok. <Link href="/kurum/dersler" className="font-semibold text-graphite underline">Dersleri düzenleyin</Link>.</Empty>
      ) : items.length === 0 && !studentSetup ? (
        <Empty>
          Soru havuzu boş. Önce <Link href="/kurum/soru-havuzu/yaz" className="font-semibold text-graphite underline">soru yazın</Link> ya da{" "}
          <Link href="/kurum/soru-havuzu/kaynaklar" className="font-semibold text-graphite underline">bir kaynaktan soru kesin</Link>.
        </Empty>
      ) : (
        <BankExamBuilder
          items={items}
          similar={similar}
          topicRank={topicRank}
          grades={grades}
          preset={edit || studentSetup ? undefined : preset}
          edit={edit}
          studentSetup={studentSetup}
          courses={courses
            .filter((c) => c.kind !== "STUDY")
            .map((c) => ({ id: c.id, label: `${c.classroomName} · ${c.name}`, classroomId: c.classroomId, classroomName: c.classroomName, subject: c.name, level: levelOf.get(c.classroomId) ?? "" }))}
          initialCourse={!studentSetup && courses.some((c) => c.id === sp.course) ? sp.course : ""}
          examTypes={newExam.types}
        />
      )}
    </div>
  );
}
