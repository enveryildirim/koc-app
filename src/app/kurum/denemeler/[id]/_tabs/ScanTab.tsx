import Link from "next/link";
import { examFormSpec, examKeys } from "@/modules/exams";
import OmrScanner from "@/shared/omr/OmrScanner";
import FormStudentNo from "@/modules/exams/ui/FormStudentNo";
import FormSvg from "@/shared/omr/FormSvg";
import { studentsForReading } from "./studentMap";
import type { Exam } from "./types";

/* ------------------------------- Optik okuma -------------------------------- */
export default async function ScanTab({ ownerId, id, exam, base, multi }: { ownerId: string; id: string; exam: Exam; base: string; multi: boolean }) {
  const { map } = await studentsForReading(ownerId);
  const spec = examFormSpec(exam.name, exam.type, exam.secs, exam.letters, { studentNumber: exam.omrStudentNo });
  return (
  <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_1fr]">
    <aside className="space-y-4">
      <div className="card p-4">
        <h2 className="font-semibold">Optik form</h2>
        <p className="mt-1 text-sm text-lead">
          Bu sınava özel form: bölüm başlıkları{multi ? `, kitapçık türü (${exam.letters.join(", ")})` : ""}
          {exam.omrStudentNo !== false ? " ve 6 haneli öğrenci numarası alanı." : "; öğrenci numarası alanı yok."}
        </p>
        <div className="mt-3">
          <FormStudentNo examId={id} on={exam.omrStudentNo !== false} />
        </div>
        <FormSvg info={spec} className="mt-3 w-full rounded ring-1 ring-rule" />
        <Link href={`${base}/form`} target="_blank" className="btn-primary mt-3 w-full">Formu yazdır</Link>
        <Link href={`${base}/form?personal=1`} target="_blank" className="btn-secondary mt-2 w-full">Kişisel formları yazdır</Link>
        <p className="mt-2 text-xs text-lead">
          Kişisel formda öğrencinin adı, numarası ve QR kodu basılıdır; numara kodlanmaz, okuyucu alt kenardaki şeritten okur. Ters ya da yan çekilen
          fotoğraflar yön işaretiyle düzeltilir.
        </p>
      </div>
      <div className="card p-4 text-sm text-lead">
        {exam.omrStudentNo !== false
          ? "Okunan öğrenci numarası kayıtlı öğrencilerle eşleştirilir (baştaki sıfırlar önemsizdir); yanlış okunan numarayı listeden düzeltebilirsiniz."
          : "Formda numara alanı yok: her formun öğrencisini listeden seçin. Kişisel formlarda numara şeritten okunur."}{" "}
        Aynı öğrenci tekrar okutulursa sonucu güncellenir.
      </div>
    </aside>
    <OmrScanner
      spec={spec}
      keys={examKeys(exam.secs, exam.letters)}
      saveUrl={`/api/org/exams/${id}/results`}
      resultsHref={`${base}?tab=results`}
      mode="exam"
      students={map}
      wrongPer={exam.wrongPer}
    />
  </div>
  );
}
