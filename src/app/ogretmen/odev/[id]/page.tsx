import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/modules/identity/server";
import { findHomeworkFor } from "@/modules/homework/server";
import HomeworkCheck from "@/modules/homework/ui/HomeworkCheck";

export const dynamic = "force-dynamic";

/** Ödev kontrolü (telefon): öğretmen yalnızca kendi dersinin ödevini açar. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff();
  const hw = await findHomeworkFor(me.ownerId, (await params).id, { teacherId: me.role === "TEACHER" ? me.teacherId : undefined });
  if (!hw) notFound();
  const due = hw.dueDate.toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
  return (
    <div className="space-y-3">
      <div>
        <Link href="/ogretmen" className="text-[13px] text-lead">‹ Bugün</Link>
        <h1 className="font-display text-xl font-bold leading-tight">{hw.title}</h1>
        <p className="text-[13px] text-lead">{hw.subject && `${hw.subject} · `}{hw.assignee} · teslim {due}{hw.rounds.length > 1 && ` · ${hw.round}. kontrol`}</p>
        {hw.description && <p className="mt-1 text-sm">{hw.description}</p>}
      </div>
      <HomeworkCheck key={hw.id} hw={hw} hrefBase="/ogretmen/odev" />
    </div>
  );
}
