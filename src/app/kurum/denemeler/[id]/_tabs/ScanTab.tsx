import Link from "next/link";
import { examFormSpec, examKeys, normNo } from "@/modules/exams";
import { examScanCode, scanResultVersions } from "@/modules/exams/server";
import OmrScanner from "@/shared/omr/OmrScanner";
import FormStudentNo from "@/modules/exams/ui/FormStudentNo";
import FormSvg from "@/shared/omr/FormSvg";
import { studentsForReading } from "./studentMap";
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
  const spec = examFormSpec(exam.name, exam.type, exam.secs, exam.letters, { studentNumber: exam.omrStudentNo, personal: exam.targetStudent ?? undefined, examCode: examScanCode(exam) });
  return (
    <div className="space-y-4">
      <details className="card px-4 py-3">
        <summary className="w-fit cursor-pointer text-sm font-semibold">Optik form ve yazdırma</summary>
        <div className="mt-3 flex flex-wrap items-start gap-4 border-t border-rule pt-3">
          <FormSvg info={spec} className="w-28 shrink-0 rounded ring-1 ring-rule" />
          <div className="min-w-0 flex-1 basis-64 space-y-3">
            <div className="flex flex-wrap gap-2">
              <Link href={`${base}/form`} target="_blank" className="btn-secondary">Formu yazdır</Link>
              {!exam.targetStudent && <Link href={`${base}/form?personal=1`} target="_blank" className="btn-secondary">Kişisel formları yazdır</Link>}
            </div>
            {exam.targetStudent ? <p className="text-sm text-lead">Form {exam.targetStudent.name} için hazırlanır. Okuyucu numarayı kimlik şeridinden alır.</p> : (
              <>
                <FormStudentNo examId={id} on={exam.omrStudentNo !== false} />
                <p className="text-sm text-lead">Kişisel formlarda öğrencinin adı ve numarası basılıdır. Okuyucu numarayı kâğıdın alt kenarındaki kimlik şeridinden alır.</p>
              </>
            )}
          </div>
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
      />
    </div>
  );
}
