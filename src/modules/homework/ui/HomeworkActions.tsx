"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Drawer from "@/shared/ui/Drawer";
import { send } from "@/shared/ui/request";
import HomeworkForm from "./HomeworkForm";

/** Ödev detay sayfasında düzenle (yan panel) / sil. */
export default function HomeworkActions({
  homework,
  subjects,
  subjectOptional,
}: {
  homework: { id: string; subject: string; title: string; description: string; dueDate: string };
  subjects: string[];
  subjectOptional?: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!confirm("Bu ödev ve tüm öğrenci durumları silinsin mi?")) return;
    setBusy(true);
    const r = await send(`/api/org/homework/${homework.id}`, "DELETE");
    if (r.ok) {
      router.push("/kurum/odevler");
      router.refresh();
    } else {
      setBusy(false);
      alert(r.error);
    }
  }

  return (
    <>
      <div className="flex gap-2">
        <button className="btn-secondary" onClick={() => setEditing(true)}>Düzenle</button>
        <button className="btn-danger" onClick={remove} disabled={busy}>Sil</button>
      </div>
      <Drawer open={editing} title="Ödevi düzenle" size="wide" onClose={() => setEditing(false)}>
        <HomeworkForm
          classrooms={[]}
          subjects={subjects}
          subjectOptional={subjectOptional}
          homeworkId={homework.id}
          initial={homework}
          onDone={() => setEditing(false)}
        />
      </Drawer>
    </>
  );
}
