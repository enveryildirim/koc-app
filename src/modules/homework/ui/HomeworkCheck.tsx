import { fullName } from "@/modules/enrollment";
import { ymd } from "@/shared/date";
import type { findHomework } from "../internal/homework";
import ContinueHomework from "./ContinueHomework";
import HomeworkRounds from "./HomeworkRounds";
import StatusEditor from "./StatusEditor";

/** Ödev kontrolü: öğrenci durumları ve maddeler, sonraki kontrole devam, işin önceki kontrolleri. Yönetim ve öğretmen ekranı ortak. */
export default function HomeworkCheck({ hw, hrefBase }: { hw: NonNullable<Awaited<ReturnType<typeof findHomework>>>; hrefBase: string }) {
  const doneBy = (studentId: string) => hw.items.filter((i) => i.checks.some((c) => c.studentId === studentId)).map((i) => i.id);
  const rows = hw.roster.map(({ student: s, status, note }) => ({ studentId: s.id, studentNo: s.studentNo, name: fullName(s), status, note, done: doneBy(s.id) }));
  return (
    <>
      <StatusEditor
        homeworkId={hw.id}
        kind={hw.kind}
        rows={rows}
        items={hw.kind === "MEMORIZATION" ? undefined : hw.items.map((i) => ({ id: i.id, text: i.text }))}
      />
      {hw.kind !== "MEMORIZATION" && rows.length > 0 && (
        <ContinueHomework
          homeworkId={hw.id}
          dueDate={ymd(hw.dueDate)}
          hasItems={hw.items.length > 0}
          hrefBase={hrefBase}
          students={rows.map((r) => {
            const next = hw.continued.get(r.studentId);
            return { id: r.studentId, name: r.name, finished: hw.items.length ? r.done.length === hw.items.length : r.status === "DONE", next: next ? { id: next.id, due: ymd(next.dueDate) } : null };
          })}
        />
      )}
      <HomeworkRounds rounds={hw.rounds} currentId={hw.id} kind={hw.kind} hrefBase={hrefBase} />
    </>
  );
}
