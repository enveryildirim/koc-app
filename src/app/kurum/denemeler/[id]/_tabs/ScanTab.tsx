import Link from "next/link";
import { examFormSpec, examKeys, normNo } from "@/modules/exams";
import { examScanCode, scanResultVersions } from "@/modules/exams/server";
import OmrScanner from "@/shared/omr/OmrScanner";
import FormStudentNo from "@/modules/exams/ui/FormStudentNo";
import FormSvg from "@/shared/omr/FormSvg";
import { classesForReading, studentsForReading } from "./studentMap";
import type { Exam } from "./types";

export default async function ScanTab({ ownerId, id, exam, base }: { ownerId: string; id: string; exam: Exam; base: string }) {
  const [{ students, map }, existing] = await Promise.all([
    studentsForReading(ownerId, exam.targetStudentId),
    scanResultVersions(ownerId, id),
  ]);
  const seen = new Set<string>();
  for (const student of students) {
    const no = normNo(student.studentNo);
    if (seen.has(no)) delete map[no];
    seen.add(no);
  }
  const classes = exam.targetStudentId ? [] : await classesForReading(ownerId, exam.courseId, students.filter((s) => map[normNo(s.studentNo)]));
  const spec = examFormSpec(exam.name, exam.type, exam.secs, exam.letters, { studentNumber: exam.omrStudentNo, personal: exam.targetStudent ?? undefined, examCode: examScanCode(exam) });
  return (
    <div className="space-y-4">
      <details className="card px-4 py-3">
        <summary className="w-fit cursor-pointer text-sm font-semibold">Optik form yazdır</summary>
        <div className="mt-3 flex flex-wrap items-start gap-4 border-t border-rule pt-3">
          <FormSvg info={spec} className="w-28 shrink-0 rounded ring-1 ring-rule" />
          {exam.targetStudent ? (
            <div className="min-w-0 flex-1 basis-64 space-y-2">
              <Link href={`${base}/form`} target="_blank" className="btn-secondary">Formu yazdır</Link>
              <p className="text-sm text-lead">Form {exam.targetStudent.name} için hazırlanır. Okuyucu numarayı kimlik şeridinden alır.</p>
            </div>
          ) : (
            <ul className="min-w-0 flex-1 basis-64 divide-y divide-rule">
              <li className="space-y-2 pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">1. Boş form</p>
                  <Link href={`${base}/form`} target="_blank" className="btn-secondary">Boş formu yazdır</Link>
                </div>
                <p className="text-sm text-lead">Tek sayfa basılır, fotokopiyle çoğaltılır. Öğrenci adını yazar, numarasını kendisi kodlar.</p>
                <FormStudentNo examId={id} on={exam.omrStudentNo !== false} />
              </li>
              <li className="space-y-2 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">2. Öğrenciye özel formlar</p>
                  <Link href={`${base}/form?personal=1`} target="_blank" className="btn-secondary">Sınıf sınıf yazdır</Link>
                </div>
                <p className="text-sm text-lead">
                  Açılan sayfada sınıf seçilir; sınıftaki her öğrenciye adı ve numarası basılı bir sayfa çıkar. Fotokopiyle çoğaltılmaz. Okuyucu numarayı alt kenardaki
                  kimlik şeridinden alır; yukarıdaki numara alanı ayarı bu formları etkilemez.
                </p>
              </li>
            </ul>
          )}
        </div>
      </details>
      <OmrScanner
        key={id}
        spec={spec}
        keys={examKeys(exam.secs, exam.letters)}
        saveUrl={`/api/org/exams/${id}/scans`}
        resultsHref={`${base}?tab=results`}
        students={map}
        existing={existing}
        wrongPer={exam.wrongPer}
        classes={classes}
      />
    </div>
  );
}
