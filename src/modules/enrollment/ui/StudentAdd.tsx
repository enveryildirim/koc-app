"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { MAX_STUDENT_NO } from "@/shared/student-number";
import Drawer, { enterSubmits } from "@/shared/ui/Drawer";
import { send } from "@/shared/ui/request";
import { EMPTY_STUDENT, StudentFields, type StudentValues } from "./StudentForm";

/**
 * Öğrenciler sayfasındaki "+ Öğrenci ekle" paneli (`?new=1`).
 * Kaydet → panel kapanır, eklenenler listede vurgulanır (`?added=<id,…>`).
 * Kaydet ve yenisini ekle → panel açık kalır; sınıf korunur, numara bir sonrakine geçer.
 */
export default function StudentAdd({
  open,
  classes,
  nextNo,
  defaultClassId = "",
}: {
  open: boolean;
  classes: { id: string; name: string }[];
  /** Önerilen numara (kurumdaki en büyük numara + 1) */
  nextNo: string;
  /** Liste bir sınıfa süzülmüşse o sınıf */
  defaultClassId?: string;
}) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const fresh = (classroomId: string, no: string): StudentValues => ({ ...EMPTY_STUDENT, classroomId, studentNo: no });
  const [v, setV] = useState<StudentValues>(() => fresh(defaultClassId, nextNo));
  const [added, setAdded] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  /** Paneli kapatır; bu oturumda eklenenler listede vurgulanır. */
  const close = (ids = added.map((a) => a.id)) => {
    const p = new URLSearchParams(params);
    p.delete("new");
    if (ids.length) p.set("added", ids.slice(-50).join(","));
    setAdded([]);
    setError("");
    router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false });
  };

  async function save(again: boolean) {
    setBusy(true);
    setError("");
    const r = await send<{ id: string }>("/api/org/students", "POST", v);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    const list = [...added, { id: r.data.id, name: `${v.firstName} ${v.lastName}` }];
    // Sıradaki numara: önerilen numaradan küçük elle bir numara girildiyse öneriye döner
    const following = Math.max(Number(nextNo) || 0, Number(v.studentNo.replace(/\s+/g, "")) + 1);
    const no = following <= MAX_STUDENT_NO ? String(following) : "";
    if (again) {
      setAdded(list);
      setV(fresh(v.classroomId, no));
      router.refresh();
    } else {
      setV(fresh(v.classroomId, no));
      close(list.map((a) => a.id));
      router.refresh();
    }
  }

  const ready = v.studentNo.trim() && v.firstName.trim() && v.lastName.trim();
  return (
    <Drawer
      open={open}
      title="Öğrenci ekle"
      onClose={() => close()}
      footer={
        <>
          <button className="btn-primary" disabled={busy || !ready} onClick={() => save(false)}>Kaydet</button>
          <button className="btn-secondary" disabled={busy || !ready} onClick={() => save(true)}>Kaydet ve yenisini ekle</button>
          <button className="btn ml-auto text-lead" onClick={() => close()}>Vazgeç</button>
        </>
      }
    >
      <form
        onSubmit={(e) => e.preventDefault()}
        onKeyDown={enterSubmits(() => ready && save(true))}
        className="space-y-3"
      >
        <StudentFields v={v} onChange={setV} classes={classes} noHint="Sıradaki numara yazıldı; okul numarasını kullanıyorsanız değiştirin." />
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {added.length > 0 && !error && (
          <p className="text-sm text-emerald-700">
            Eklendi: {added.map((a) => a.name).join(", ")}
          </p>
        )}
      </form>
    </Drawer>
  );
}
