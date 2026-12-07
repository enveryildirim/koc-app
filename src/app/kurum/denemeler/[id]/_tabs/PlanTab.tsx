import Link from "next/link";
import { examPlanCoverage } from "@/modules/planning/server";
import ExamPlanCoverage from "@/modules/planning/ui/ExamPlanCoverage";
import { Empty } from "@/shared/ui/kurum";
import ClassFilter from "./ClassFilter";
import type { ClassOption } from "./types";

/* ------------------------------ Yıllık plan uyumu ------------------------------ */
export default async function PlanTab({ ownerId, id, base, classes, classId }: { ownerId: string; id: string; base: string; classes: ClassOption[]; classId: string }) {
  const cov = await examPlanCoverage(ownerId, id);
  const shown = (cov?.classes ?? []).filter((c) => !classId || c.classroomId === classId);
  return (
    <>
      {!cov?.hasTopics ? (
        <Empty>
          Plan uyumu için sorulara konu atanmış olmalı. <Link className="font-semibold text-brand-600" href={`${base}?tab=key`}>Cevap anahtarı</Link> ekranındaki
          “Konular / kazanımlar” bölümünden ekleyebilirsiniz.
        </Empty>
      ) : shown.length === 0 ? (
        <Empty>Bu denemede sınıfı olan öğrenci sonucu yok.</Empty>
      ) : (
        <>
          <div className="no-print mb-4 flex flex-wrap items-center gap-2">
            <ClassFilter base={base} tab="plan" classes={classes} classId={classId} />
          </div>
          <ExamPlanCoverage classes={shown} examDate={cov.exam.date} />
        </>
      )}
    </>
  );
}
